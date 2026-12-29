import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import {
  dhakaDateString,
  monthStartDay,
  weekStartMonday,
} from "../dates.js";
import { json } from "../http.js";
import { budgetMonthKey } from "../money-month.js";
import {
  awards,
  claims,
  datePlans,
  moneyMonthLimits,
  moneyTransactions,
  notes,
  plans,
  users,
} from "../mongo.js";
import { EXTRA_DATE_COST } from "../reward-rules.js";
import { computeStreak } from "../streak.js";
import { getMonthEarned, getWallet } from "../wallet.js";

type PersonDigest = {
  role: string;
  displayName: string;
  streak: number;
  weekStars: number;
  weekDone: number;
  weekTotal: number;
  topTasks: string[];
  monthProgressPct: number;
  dateEligible: boolean;
  walletBalance: number;
};

async function personWeek(
  u: {
    _id?: { toString(): string };
    role: string;
    displayName?: string;
  },
  today: string,
  weekStart: string,
  monthStart: string,
): Promise<PersonDigest> {
  const id = String(u._id);
  const planCol = await plans();
  const awardCol = await awards();
  const weekPlans = await planCol
    .find({
      ownerId: id,
      planDate: { $gte: weekStart, $lte: today },
      confirmed: true,
    })
    .toArray();

  let weekDone = 0;
  let weekTotal = 0;
  const titleCounts = new Map<string, { title: string; n: number }>();
  for (const p of weekPlans) {
    for (const t of p.tasks ?? []) {
      weekTotal += 1;
      if (t.completed) {
        weekDone += 1;
        const key = t.title.trim().toLowerCase();
        const prev = titleCounts.get(key);
        titleCounts.set(key, {
          title: t.title.trim(),
          n: (prev?.n ?? 0) + 1,
        });
      }
    }
  }
  const topTasks = [...titleCounts.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => x.title);

  const weekStars = await awardCol.countDocuments({
    ownerId: id,
    studyStar: true,
    awardDate: { $gte: weekStart, $lte: today },
  });
  const streak = await computeStreak(id, today);
  const wallet = await getWallet(id);
  const monthEarned = await getMonthEarned(id, monthStart, today);
  const role = u.role;
  const dateChoice =
    role === "emon"
      ? "date_with_arin"
      : role === "arin"
        ? "date_with_emon"
        : null;
  const monthKey = today.slice(0, 7);
  const dateClaim = dateChoice
    ? await (
        await claims()
      ).findOne({
        ownerId: id,
        monthKey,
        choice: dateChoice,
        cancelled: { $ne: true },
      })
    : null;
  const dateEligible =
    Boolean(dateChoice) && !dateClaim && wallet.balance >= EXTRA_DATE_COST;

  return {
    role,
    displayName:
      u.displayName ||
      (role === "arin" ? "Arin" : role === "emon" ? "Emon" : "Friend"),
    streak,
    weekStars,
    weekDone,
    weekTotal,
    topTasks,
    monthProgressPct: Math.min(
      100,
      Math.round((monthEarned / EXTRA_DATE_COST) * 100),
    ),
    dateEligible,
    walletBalance: wallet.balance,
  };
}

async function safeToSpendForRole(role: string, today: string) {
  if (role !== "arin" && role !== "emon") return null;
  const monthKey = budgetMonthKey({
    date: today,
    kind: "expense",
    category: "Food",
  });
  const limitDoc = await (await moneyMonthLimits()).findOne({
    person: role,
    monthKey,
  });
  const limitTk = limitDoc?.limitTk ?? 0;
  if (!limitTk) return null;
  const txs = await (await moneyTransactions())
    .find({
      person: role,
      monthKey,
      kind: "expense",
      hiddenDuplicate: { $ne: true },
    })
    .project({ amountTk: 1 })
    .toArray();
  const spent = txs.reduce((s, t) => s + Number(t.amountTk || 0), 0);
  return Math.max(0, Math.round(limitTk - spent));
}

/** Sunday-ready duo digest for Together + optional email. */
export async function handleWeekDigest(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const today = dhakaDateString();
  const weekStart = weekStartMonday(today);
  const monthStart = monthStartDay(today);
  const { ObjectId } = await import("../mongo.js");
  const { getPartnerDoc } = await import("../partner.js");
  const userCol = await users();
  const me = await userCol.findOne({ _id: new ObjectId(user.id) });
  const partnerDoc = await getPartnerDoc(user.id, user.role);
  const duo = [me, partnerDoc].filter(Boolean) as NonNullable<typeof me>[];

  const people = await Promise.all(
    duo.map((u) => personWeek(u, today, weekStart, monthStart)),
  );
  if(partnerDoc&&partnerDoc.nudgePrefs?.shareTasks !== true)people[duo.findIndex(u=>String(u._id)===String(partnerDoc._id))].topTasks=[];
  people.sort((a, b) => a.role.localeCompare(b.role));
  const ownerIds = duo.filter(u=>String(u._id)===user.id||u.nudgePrefs?.shareNotebook === true).map((u) => String(u._id));
  const photoPlans = await (await plans())
    .find({
      ownerId: { $in: ownerIds },
      planDate: { $gte: weekStart, $lte: today },
      confirmed: true,
      photoFileId: { $nin: [null, ""] },
    })
    .project({ planDate: 1, photoFileId: 1, ownerId: 1, photoS3Key: 1 })
    .sort({ planDate: -1 })
    .limit(6)
    .toArray();

  const viewerSafe = await safeToSpendForRole(user.role, today);

  return json(
    200,
    {
      today,
      weekStart,
      people,
      photos: photoPlans.map((p) => ({
        planDate: p.planDate,
        photoFileId: p.photoFileId,
        photoS3Key: p.photoS3Key ?? null,
        ownerId: p.ownerId,
      })),
      safeToSpendTk: viewerSafe,
      extraDateCost: EXTRA_DATE_COST,
    },
    event,
  );
}

type TimelineItem = {
  at: string;
  kind: "photo" | "note" | "date" | "star" | "close";
  title: string;
  body?: string | null;
  photoFileId?: string | null;
  meta?: Record<string, unknown>;
};

/** Chronological “Us” story for a month. */
export async function handleTogetherTimeline(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const qs = event.queryStringParameters ?? {};
  const month =
    qs.month && /^\d{4}-\d{2}$/.test(qs.month)
      ? qs.month
      : dhakaDateString().slice(0, 7);
  const start = `${month}-01`;
  const end = `${month}-31`;
  const items: TimelineItem[] = [];
  const { duoOwnerIds, displayNameFor } = await import("../partner.js");
  const { ObjectId } = await import("../mongo.js");
  const ownerIds = await duoOwnerIds(user.id, user.role);
  const other=ownerIds.find(id=>id!==user.id);
  const peer=other?await (await users()).findOne({_id:new ObjectId(other)}):null;
  const photoOwners=peer?.nudgePrefs?.shareNotebook !== true?[user.id]:ownerIds;

  const photoPlans = await (await plans())
    .find({
      ownerId: { $in: photoOwners },
      planDate: { $gte: start, $lte: end },
      confirmed: true,
      photoFileId: { $nin: [null, ""] },
    })
    .project({ planDate: 1, photoFileId: 1, ownerId: 1, tasks: 1 })
    .toArray();
  for (const p of photoPlans) {
    items.push({
      at: `${p.planDate}T12:00:00+06:00`,
      kind: "photo",
      title: `Notebook · ${p.planDate}`,
      body: `${Array.isArray(p.tasks) ? p.tasks.length : 0} tasks`,
      photoFileId: p.photoFileId ?? null,
      meta: { ownerId: p.ownerId },
    });
  }

  const noteRows = await (await notes())
    .find({
      authorId: { $in: ownerIds },
      createdAt: {
        $gte: new Date(`${start}T00:00:00+06:00`),
        $lte: new Date(`${end}T23:59:59+06:00`),
      },
    })
    .sort({ createdAt: -1 })
    .limit(40)
    .toArray();
  for (const n of noteRows) {
    items.push({
      at: n.createdAt.toISOString(),
      kind: "note",
      title: n.authorName || "Note",
      body: n.body,
      meta: { authorRole: n.authorRole },
    });
  }

  const dates = await (await datePlans())
    .find({
      dateKey: { $gte: start, $lte: end },
      authorId: { $in: ownerIds },
    })
    .limit(20)
    .toArray();
  for (const d of dates) {
    items.push({
      at: `${d.dateKey}T18:00:00+06:00`,
      kind: "date",
      title: `Date plan · ${d.dateKey}`,
      body: `${d.authorName.split(/\s+/)[0] || "Partner"}’s answers`,
      meta: { authorRole: d.authorRole },
    });
  }

  const stars = await (await awards())
    .find({
      ownerId: { $in: ownerIds },
      studyStar: true,
      awardDate: { $gte: start, $lte: end },
    })
    .project({ awardDate: 1, ownerId: 1, score: 1 })
    .toArray();
  const userCol = await users();
  const byId = new Map(
    (
      await userCol
        .find({ _id: { $in: ownerIds.map((id) => new ObjectId(id)) } })
        .toArray()
    ).map((u) => [String(u._id), displayNameFor(u)]),
  );
  for (const s of stars) {
    items.push({
      at: `${s.awardDate}T20:00:00+06:00`,
      kind: "star",
      title: `Study star · ${byId.get(String(s.ownerId)) || "Someone"}`,
      body: s.score != null ? `Score ${s.score}` : null,
      meta: { ownerId: s.ownerId },
    });
  }

  items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  return json(
    200,
    {
      month,
      viewerRole: user.role,
      items: items.slice(0, 80),
    },
    event,
  );
}
