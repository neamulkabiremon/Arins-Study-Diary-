import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { dhakaDateString, weekStartMonday } from "../dates.js";
import { flagsFromUser } from "../feature-flags.js";
import { json, parseJsonBody } from "../http.js";
import { claims, ObjectId, users } from "../mongo.js";
import {
  costForClaim,
  isDateChoice,
  monthKeyFromDate,
  type RewardChoice,
} from "../reward-rules.js";
import { cancelClaimSchema, claimSchema, fulfillSchema } from "../schema.js";
import { getWallet } from "../wallet.js";

export async function handleClaimReward(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const userDoc = await (await users()).findOne({
    _id: new ObjectId(user.id),
  });
  if (userDoc && !flagsFromUser(userDoc).rewards) {
    return json(
      403,
      { error: "Rewards are turned off for this account in Admin." },
      event,
    );
  }
  const body = claimSchema.parse(parseJsonBody(event)) as {
    choice: RewardChoice;
    amount?: number;
    note?: string;
    paymentMethod?: string;
    paymentNumber?: string;
    datePlan?: {
      activity: string;
      whenText: string;
      place?: string | null;
    };
  };
  const { choice, amount, note, paymentMethod, paymentNumber, datePlan } = body;
  const today = dhakaDateString();
  const weekStart = weekStartMonday(today);
  const monthKey = monthKeyFromDate(today);
  const claimCol = await claims();

  if (choice === "cash") {
    if (!paymentMethod || !paymentNumber?.trim()) {
      return json(
        400,
        {
          error:
            "For cash withdraw, add bKash/Rocket (or Nagad) and your number.",
        },
        event,
      );
    }
  }

  const priced = costForClaim(choice, amount, user.role);
  if (!priced.ok) {
    return json(400, { error: priced.error }, event);
  }

  const wallet = await getWallet(user.id);
  if (wallet.balance < priced.points) {
    return json(
      403,
      {
        error: `Not enough points. Need ${priced.points}, you have ${wallet.balance}.`,
        balance: wallet.balance,
        needed: priced.points,
      },
      event,
    );
  }

  if (isDateChoice(choice)) {
    const already = await claimCol.findOne({
      ownerId: user.id,
      choice,
      monthKey,
      cancelled: { $ne: true },
    });
    if (already) {
      return json(
        403,
        {
          error:
            "That date reward is once per month — already claimed. Keep studying for next month!",
        },
        event,
      );
    }
  }

  try {
    const result = await claimCol.insertOne({
      ownerId: user.id,
      weekStart,
      monthKey,
      choice,
      pointsSpent: priced.points,
      tkAmount: priced.tk ?? null,
      note: note?.trim() || null,
      paymentMethod: paymentMethod ?? null,
      paymentNumber: paymentNumber?.trim() || null,
      datePlan: datePlan
        ? {
            activity: datePlan.activity.trim(),
            whenText: datePlan.whenText.trim(),
            place: datePlan.place?.trim() || null,
          }
        : null,
      fulfillPhotoId: null,
      claimedAt: new Date(),
      fulfilled: false,
      fulfilledAt: null,
      fulfilledBy: null,
      cancelled: false,
      cancelledAt: null,
      cancelledBy: null,
    });

    // Race guard: getWallet clamps at 0, so detect overspend via spent > earned.
    const nextWallet = await getWallet(user.id);
    if (nextWallet.spent > nextWallet.earned) {
      await claimCol.updateOne(
        { _id: result.insertedId },
        {
          $set: {
            cancelled: true,
            cancelledAt: new Date(),
            cancelledBy: "system-overspend",
          },
        },
      );
      const fixed = await getWallet(user.id);
      return json(
        403,
        {
          error: `Not enough points. Need ${priced.points}, you have ${fixed.balance}.`,
          balance: fixed.balance,
          needed: priced.points,
        },
        event,
      );
    }

    // Always email Emon + Arin on any points spend
    void import("../mail/smtp.js")
      .then(async ({ arinEmail, emonEmail, sendMail }) => {
        const {
          claimConfirmArinEmail,
          claimNotifyEmonEmail,
        } = await import("../mail/templates.js");
        const diaryUrl = process.env.DIARY_APP_URL;
        const claimerName =
          user.displayName || (user.role === "arin" ? "Arin" : "Emon");
        const payload = {
          claimerName,
          claimerRole: user.role,
          choice,
          pointsSpent: priced.points,
          balanceAfter: nextWallet.balance,
          note: note ?? null,
          tkAmount: priced.tk ?? null,
          paymentMethod: paymentMethod ?? null,
          paymentNumber: paymentNumber ?? null,
          datePlan: datePlan
            ? {
                activity: datePlan.activity,
                whenText: datePlan.whenText,
                place: datePlan.place ?? null,
              }
            : null,
          diaryUrl,
        };
        const toEmon = emonEmail();
        const toArin = arinEmail();
        if (toEmon) {
          const mail = claimNotifyEmonEmail(payload);
          await sendMail({ to: toEmon, ...mail });
        }
        if (toArin) {
          const mail = claimConfirmArinEmail(payload);
          await sendMail({ to: toArin, ...mail });
        }
      })
      .catch((err) => console.error("[mail] claim notify failed", err));

    return json(
      200,
      {
        claim: {
          id: String(result.insertedId),
          weekStart,
          choice,
          pointsSpent: priced.points,
          tkAmount: priced.tk ?? null,
          claimedAt: new Date().toISOString(),
          fulfilled: false,
        },
        wallet: nextWallet,
      },
      event,
    );
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: number }).code === 11000
    ) {
      return json(
        409,
        {
          error:
            "That date reward is once per month — already claimed. Keep studying for next month!",
        },
        event,
      );
    }
    throw err;
  }
}

export async function handleFulfillReward(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  if (user.role !== "emon") {
    return json(403, { error: "Only Emon can mark rewards as done." }, event);
  }
  const { claimId, photoFileId } = fulfillSchema.parse(parseJsonBody(event));
  const claimCol = await claims();

  let _id: ObjectId;
  try {
    _id = new ObjectId(claimId);
  } catch {
    return json(400, { error: "Invalid claim id" }, event);
  }

  const existing = await claimCol.findOne({ _id });
  if (!existing || existing.cancelled) {
    return json(404, { error: "Claim not found" }, event);
  }

  const result = await claimCol.findOneAndUpdate(
    { _id, cancelled: { $ne: true }, fulfilled: { $ne: true } },
    {
      $set: {
        fulfilled: true,
        fulfilledAt: new Date(),
        fulfilledBy: user.id,
        ...(photoFileId ? { fulfillPhotoId: photoFileId } : {}),
      },
    },
    { returnDocument: "after" },
  );

  if (!result) {
    return json(404, { error: "Claim not found or already fulfilled" }, event);
  }

  return json(
    200,
    {
      claim: {
        id: String(result._id),
        weekStart: result.weekStart,
        choice: result.choice,
        pointsSpent: result.pointsSpent ?? null,
        tkAmount: result.tkAmount ?? null,
        fulfillPhotoId: result.fulfillPhotoId ?? null,
        fulfilled: result.fulfilled,
      },
    },
    event,
  );
}

/** Owner or partner can cancel a pending (unfulfilled) claim — points return. */
export async function handleCancelReward(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { claimId } = cancelClaimSchema.parse(parseJsonBody(event));
  const claimCol = await claims();

  let _id: ObjectId;
  try {
    _id = new ObjectId(claimId);
  } catch {
    return json(400, { error: "Invalid claim id" }, event);
  }

  const existing = await claimCol.findOne({ _id });
  if (!existing || existing.cancelled) {
    return json(404, { error: "Claim not found" }, event);
  }
  if (existing.fulfilled) {
    return json(
      403,
      { error: "Already marked done — cannot cancel." },
      event,
    );
  }

  // Owner cancels own claim, or Emon (admin) cancels any open claim.
  const isOwner = existing.ownerId === user.id;
  const isEmonAdmin = user.role === "emon";
  if (!isOwner && !isEmonAdmin) {
    return json(403, { error: "Not allowed to cancel this claim." }, event);
  }

  const result = await claimCol.findOneAndUpdate(
    { _id, fulfilled: false, cancelled: { $ne: true } },
    {
      $set: {
        cancelled: true,
        cancelledAt: new Date(),
        cancelledBy: user.id,
      },
    },
    { returnDocument: "after" },
  );

  if (!result) {
    return json(404, { error: "Claim not found" }, event);
  }

  const wallet = await getWallet(result.ownerId);

  return json(
    200,
    {
      claim: {
        id: String(result._id),
        choice: result.choice,
        pointsSpent: result.pointsSpent ?? null,
        cancelled: true,
      },
      wallet: result.ownerId === user.id ? wallet : undefined,
      ownerWallet: wallet,
    },
    event,
  );
}
