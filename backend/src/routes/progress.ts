import {frogAccess} from "./frog-access.js";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { dhakaDateString, monthStartDay, weekStartMonday } from "../dates.js";
import { json } from "../http.js";
import { ObjectId, awards, claims, notes, plans, users } from "../mongo.js";
import {
  EXTRA_DATE_COST,
  isDateChoice,
  monthKeyFromDate,
} from "../reward-rules.js";
import { computeStreak } from "../streak.js";
import { getMonthEarned, getWallet } from "../wallet.js";

/** Wallet + weekly stars + date progress for Rewards page (own account). */
export async function handleGetWeekProgress(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const today = dhakaDateString();
  const weekStart = weekStartMonday(today);
  const monthKey = monthKeyFromDate(today);
  const monthStart = monthStartDay(today);
  const awardCol = await awards();
  const claimCol = await claims();
  const streak = await computeStreak(user.id, today);

  const starRows = await awardCol
    .find({
      ownerId: user.id,
      studyStar: true,
      awardDate: { $gte: weekStart, $lte: today },
    })
    .project({ awardDate: 1 })
    .toArray();

  const starDays = starRows
    .map((r) => r.awardDate as string)
    .filter(Boolean)
    .sort();

  const starCount = starDays.length;
  const claim = await claimCol.findOne(
    { ownerId: user.id, cancelled: { $ne: true } },
    { sort: { claimedAt: -1 } },
  );

  const wallet = await getWallet(user.id);
  const monthEarned = await getMonthEarned(user.id, monthStart, today);

  const dateChoicesThisMonth =
    user.role === "emon"
      ? (["date_tour_arin", "date_room_arin", "date_with_arin"] as const)
      : (["date_with_emon"] as const);
  const monthDateClaims = await claimCol
    .find({
      ownerId: user.id,
      monthKey,
      cancelled: { $ne: true },
      choice: { $in: [...dateChoicesThisMonth] },
    })
    .project({ choice: 1 })
    .toArray();
  const claimedChoicesThisMonth = monthDateClaims
    .map((c) => c.choice as string)
    .filter(Boolean);
  const dateClaimedThisMonth = claimedChoicesThisMonth.includes(
    user.role === "emon" ? "date_with_arin" : "date_with_emon",
  );
  const dateEligible =
    !dateClaimedThisMonth && wallet.balance >= EXTRA_DATE_COST;

  const recentClaims = await claimCol
    .find({ ownerId: user.id, cancelled: { $ne: true } })
    .sort({ claimedAt: -1 })
    .limit(8)
    .toArray();

  return json(
    200,
    {
      weekStart,
      starDays,
      starCount,
      unlocked: wallet.balance >= 150,
      unlockedSoft: wallet.balance >= 150,
      unlockedMid: wallet.balance >= 1000,
      unlockedHigh: wallet.balance >= 2000,
      claimed: false,
      claimedChoice: claim?.choice ?? null,
      fulfilled: claim?.fulfilled ?? false,
      fullPlanDaysThisMonth: 0,
      dateClaimedThisMonth,
      claimedChoicesThisMonth,
      dateEligible,
      dateMinFullPlans: 0,
      wallet,
      monthEarned,
      extraDateCost: EXTRA_DATE_COST,
      monthProgressPct: Math.min(
        100,
        Math.round((monthEarned / EXTRA_DATE_COST) * 100),
      ),
      streak,
      recentClaims: recentClaims.map((c) => ({
        id: String(c._id),
        choice: c.choice,
        pointsSpent: c.pointsSpent ?? 0,
        tkAmount: c.tkAmount ?? null,
        note: c.note ?? null,
        fulfillPhotoId: c.fulfillPhotoId ?? null,
        datePlan: c.datePlan ?? null,
        claimedAt: c.claimedAt.toISOString(),
        fulfilled: c.fulfilled,
      })),
      claim: claim
        ? {
            id: String(claim._id),
            weekStart: claim.weekStart,
            choice: claim.choice,
            claimedAt: claim.claimedAt.toISOString(),
            fulfilled: claim.fulfilled,
            fulfilledAt: claim.fulfilledAt
              ? claim.fulfilledAt.toISOString()
              : null,
          }
        : null,
    },
    event,
  );
}

/** Partner's today plan + points (read-only sync for the duo). */
export async function handleGetPartnerToday(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { getPartnerDoc, displayNameFor } = await import("../partner.js");
  const partner = await getPartnerDoc(user.id, user.role);
  if (!partner) {
    return json(404, { error: "Partner account not found" }, event);
  }
  const partnerId = String(partner._id);
  const partnerRole = partner.role;
  const { dhakaDateString } = await import("../dates.js");
  const planDate = dhakaDateString();
  const me=await (await users()).findOne({_id:new ObjectId(user.id)});
  if(!me)return json(403,{error:"Account unavailable"},event);
  const access={mine:frogAccess(me,partnerId),theirs:frogAccess(partner,user.id)};
  const plan = access.theirs.state!=="shared"?null:await (await plans()).findOne({
    ownerId: partnerId,
    planDate,
    confirmed: true,
  });
  const wallet = await getWallet(partnerId);
  const monthKey = monthKeyFromDate(planDate);
  const dateChoice =
    partnerRole === "emon"
      ? "date_with_arin"
      : partnerRole === "arin"
        ? "date_with_emon"
        : null;
  const dateClaim = dateChoice
    ? await (
        await claims()
      ).findOne({
        ownerId: partnerId,
        choice: dateChoice,
        monthKey,
        cancelled: { $ne: true },
      })
    : null;

  const streak = await computeStreak(partnerId, planDate);
  const award = await (await awards()).findOne({
    ownerId: partnerId,
    awardDate: planDate,
  });
  const mood =
    (award?.mood as string | null | undefined) ??
    (partner.moodDate === planDate ? partner.moodToday : null) ??
    null;
  const focusRaw = partner.nudgePrefs?.shareTasks !== true?null:partner.focusStatus;
  const focusStatus =
    focusRaw && focusRaw.endsAt && new Date(focusRaw.endsAt) > new Date()
      ? {
          taskId: focusRaw.taskId,
          taskTitle: focusRaw.taskTitle ?? null,
          minutes: focusRaw.minutes,
          note: focusRaw.note ?? null,
          endsAt:
            focusRaw.endsAt instanceof Date
              ? focusRaw.endsAt.toISOString()
              : String(focusRaw.endsAt),
          startedAt:
            focusRaw.startedAt instanceof Date
              ? focusRaw.startedAt.toISOString()
              : String(focusRaw.startedAt),
        }
      : null;

  const frog = plan?.tasks?.find((t) => t.isFrog) ?? null;
  const lastTaskDone = [...(plan?.tasks ?? [])]
    .filter((t) => t.completed && t.completedAt)
    .sort((a, b) => {
      const at = a.completedAt instanceof Date ? a.completedAt.getTime() : 0;
      const bt = b.completedAt instanceof Date ? b.completedAt.getTime() : 0;
      return bt - at;
    })[0];

  return json(
    200,
    {
      planDate,
      access,
      partner: {
        id: partnerId,
        role: partnerRole,
        displayName: displayNameFor(partner),
        email: partner.email,
        avatarDataUrl: partner.avatarDataUrl ?? null,
        lastActive: partner.lastActive
          ? partner.lastActive instanceof Date
            ? partner.lastActive.toISOString()
            : String(partner.lastActive)
          : null,
        mood,
        streak,
        focusStatus,
      },
      plan: plan
        ? {
            id: String(plan._id),
            planDate: plan.planDate,
            photoPath: partner.nudgePrefs?.shareTasks!==true||partner.nudgePrefs?.shareNotebook !== true?null:plan.photoFileId ?? null,
            confirmed: plan.confirmed,
            tasks: (plan.tasks ?? []).map((t) => partner.nudgePrefs?.shareTasks!==true?{id:t.id,title:t.title,completed:t.completed,isFrog:t.isFrog,sortOrder:t.sortOrder,tags:[]}:({
              ...t,
              completedAt: t.completedAt
                ? t.completedAt instanceof Date
                  ? t.completedAt.toISOString()
                  : t.completedAt
                : null,
            })),
          }
        : null,
      pulse: {
        frogDone: Boolean(frog?.completed),
        frogTitle: frog?.title ?? null,
        lastCompletedAt: lastTaskDone?.completedAt
          ? lastTaskDone.completedAt instanceof Date
            ? lastTaskDone.completedAt.toISOString()
            : String(lastTaskDone.completedAt)
          : null,
        lastCompletedTitle: lastTaskDone?.title ?? null,
      },
      wallet,
      dateClaimedThisMonth: Boolean(dateClaim),
      extraDateCost: EXTRA_DATE_COST,
    },
    event,
  );
}

/** Shared person row for duo board + admin (streak, stars, today plan). */
async function buildBoardPerson(
  u: {
    _id?: { toString(): string } | string;
    role: string;
    displayName?: string;
    email: string;
    avatarDataUrl?: string | null;
  },
  today: string,
  weekStart: string,
  monthStart: string,
) {
  const id = String(u._id);
  const planCol = await plans();
  const awardCol = await awards();
  const wallet = await getWallet(id);
  const streak = await computeStreak(id, today);
  const monthEarned = await getMonthEarned(id, monthStart, today);
  const plan = await planCol.findOne({
    ownerId: id,
    planDate: today,
    confirmed: true,
  });
  const award = await awardCol.findOne({ ownerId: id, awardDate: today });
  const weekStars = await awardCol.countDocuments({
    ownerId: id,
    studyStar: true,
    awardDate: { $gte: weekStart, $lte: today },
  });
  const tasks = plan?.tasks ?? [];
  const done = tasks.filter((t) => t.completed).length;
  const total = tasks.length;
  const frog = tasks.find((t) => t.isFrog) ?? null;
  return {
    id,
    role: u.role as "arin" | "emon",
    displayName:
      u.displayName || (u.role === "arin" ? "Arin Mahi" : "Emon"),
    email: u.email,
    avatarDataUrl: u.avatarDataUrl ?? null,
    streak,
    weekStars,
    monthEarned,
    walletBalance: wallet.balance,
    today: {
      hasPlan: Boolean(plan),
      done,
      total,
      pct: total ? Math.round((done / total) * 100) : 0,
      score: award?.score ?? 0,
      studyStar: Boolean(award?.studyStar),
      frogDone: Boolean(frog?.completed),
      frogTitle: frog?.title ?? null,
    },
  };
}

/**
 * Duo leaderboard for Us/Together — both Arin & Emon can read.
 * Soft competition: today %, streak, week stars, month points earned.
 */
export async function handleGetLeaderboard(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const today = dhakaDateString();
  const weekStart = weekStartMonday(today);
  const monthStart = monthStartDay(today);
  const userCol = await users();
  const { ObjectId } = await import("../mongo.js");
  const { getPartnerDoc } = await import("../partner.js");
  const me = await userCol.findOne({ _id: new ObjectId(user.id) });
  const partnerDoc = await getPartnerDoc(user.id, user.role);
  const duo = [me, partnerDoc].filter(Boolean) as NonNullable<typeof me>[];

  const people = await Promise.all(
    duo.map((u) => buildBoardPerson(u, today, weekStart, monthStart)),
  );
  if(partnerDoc&&frogAccess(partnerDoc,user.id).state!=="shared"){
    const row=people.find(p=>p.id===String(partnerDoc._id));
    if(row)row.today.frogTitle=null;
  }
  people.sort((a, b) => a.role.localeCompare(b.role));

  return json(
    200,
    {
      planDate: today,
      weekStart,
      viewerRole: user.role,
      people,
    },
    event,
  );
}

/** Emon admin: both wallets, today plans, open + recent claims. */
export async function handleGetEmonDashboard(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  if (user.role !== "emon") {
    return json(403, { error: "Admin portal is for Emon only." }, event);
  }

  const today = dhakaDateString();
  const weekStart = weekStartMonday(today);
  const monthStart = monthStartDay(today);
  const userCol = await users();
  const claimCol = await claims();
  const awardCol = await awards();
  const noteCol = await notes();

  // Admin stays the legacy duo — never dump every public signup.
  const allUsers = await userCol
    .find({ role: { $in: ["arin", "emon"] } })
    .toArray();
  const people = await Promise.all(
    allUsers.map(async (u) => {
      const board = await buildBoardPerson(u, today, weekStart, monthStart);
      const award = await awardCol.findOne({
        ownerId: board.id,
        awardDate: today,
      });
      return {
        id: board.id,
        role: board.role,
        displayName: board.displayName,
        email: board.email,
        avatarDataUrl: board.avatarDataUrl,
        lastActive: u.lastActive
          ? u.lastActive instanceof Date
            ? u.lastActive.toISOString()
            : String(u.lastActive)
          : null,
        mood:
          (award?.mood as string | null | undefined) ??
          (u.moodDate === today ? u.moodToday : null) ??
          null,
        streak: board.streak,
        weekStars: board.weekStars,
        monthEarned: board.monthEarned,
        wallet: await getWallet(board.id),
        features: {
          money: u.featureFlags?.money ?? true,
          rewards: u.featureFlags?.rewards ?? true,
          diary: u.featureFlags?.diary ?? true,
          interview: u.featureFlags?.interview ?? true,
          french: u.featureFlags?.french ?? true,
          hsc: u.featureFlags?.hsc ?? true,
          awsExam: u.featureFlags?.awsExam ?? true,
        },
        today: {
          hasPlan: board.today.hasPlan,
          done: board.today.done,
          total: board.today.total,
          score: board.today.score,
          studyStar: board.today.studyStar,
        },
      };
    }),
  );

  const openClaims = await claimCol
    .find({ fulfilled: false, cancelled: { $ne: true } })
    .sort({ claimedAt: -1 })
    .limit(40)
    .toArray();

  const recentClaims = await claimCol
    .find({ cancelled: { $ne: true } })
    .sort({ claimedAt: -1 })
    .limit(30)
    .toArray();

  const recentNotes = await noteCol
    .find({})
    .sort({ createdAt: -1 })
    .limit(15)
    .toArray();

  const mapClaim = (c: (typeof openClaims)[0]) => ({
    id: String(c._id),
    ownerId: c.ownerId,
    weekStart: c.weekStart,
    choice: c.choice,
    pointsSpent: c.pointsSpent ?? null,
    tkAmount: c.tkAmount ?? null,
    note: c.note ?? null,
    paymentMethod: c.paymentMethod ?? null,
    paymentNumber: c.paymentNumber ?? null,
    datePlan: c.datePlan ?? null,
    fulfillPhotoId: c.fulfillPhotoId ?? null,
    claimedAt: c.claimedAt.toISOString(),
    fulfilled: c.fulfilled,
    fulfilledAt: c.fulfilledAt ? c.fulfilledAt.toISOString() : null,
    isDate: isDateChoice(c.choice),
  });

  return json(
    200,
    {
      planDate: today,
      people,
      openClaims: openClaims.map(mapClaim),
      recentClaims: recentClaims.map(mapClaim),
      notes: recentNotes.map((n) => ({
        id: String(n._id),
        body: n.body,
        createdAt: n.createdAt.toISOString(),
        createdBy: n.authorId,
        authorRole: n.authorRole ?? null,
        authorName: n.authorName ?? null,
      })),
      // Back-compat for older clients
      claims: openClaims.map(mapClaim),
    },
    event,
  );
}
