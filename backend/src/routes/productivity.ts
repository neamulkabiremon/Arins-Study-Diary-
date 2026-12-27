import {z} from "zod";
import { randomUUID } from "crypto";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import {
  dhakaDateString,
  dhakaTomorrowString,
  weekStartMonday,
} from "../dates.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, awards, plans, moneyTransactions, users } from "../mongo.js";
import {
  addTaskSchema,
  brainDumpSchema,
  goalUpsertSchema,
  habitCheckSchema,
  habitUpsertSchema,
  routineUpsertSchema,
  extractResponseSchema,
} from "../schema.js";
import type { StudyTaskDoc, TaskTag, UserDoc } from "../types.js";
import { computeScore } from "../scoring.js";

type ProductivityState = NonNullable<UserDoc["productivity"]>;

function emptyProductivity(): ProductivityState {
  return {
    routines: [],
    habits: [],
    goals: [],
    comebackDates: [],
  };
}

async function loadProductivity(userId: string): Promise<{
  col: Awaited<ReturnType<typeof users>>;
  doc: UserDoc;
  productivity: ProductivityState;
}> {
  const col = await users();
  const doc = await col.findOne({ _id: new ObjectId(userId) });
  if (!doc) {
    throw Object.assign(new Error("User not found"), { statusCode: 404 });
  }
  return {
    col,
    doc,
    productivity: {
      ...emptyProductivity(),
      ...(doc.productivity ?? {}),
      routines: doc.productivity?.routines ?? [],
      habits: doc.productivity?.habits ?? [],
      goals: doc.productivity?.goals ?? [],
      comebackDates: doc.productivity?.comebackDates ?? [],
    },
  };
}

async function saveProductivity(
  col: Awaited<ReturnType<typeof users>>,
  userId: string,
  productivity: ProductivityState,
) {
  await col.updateOne(
    { _id: new ObjectId(userId) },
    { $set: { productivity, lastActive: new Date() } },
  );
}

function serializePlan(plan: {
  _id?: { toString(): string };
  ownerId: string;
  planDate: string;
  photoFileId?: string | null;
  confirmed: boolean;
  tasks: StudyTaskDoc[];
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: String(plan._id),
    ownerId: plan.ownerId,
    planDate: plan.planDate,
    photoPath: plan.photoFileId ?? null,
    confirmed: Boolean(plan.confirmed),
    tasks: (plan.tasks ?? []).map((t) => ({
      ...t,
      completedAt: t.completedAt
        ? t.completedAt instanceof Date
          ? t.completedAt.toISOString()
          : t.completedAt
        : null,
    })),
    createdAt:
      plan.createdAt instanceof Date
        ? plan.createdAt.toISOString()
        : String(plan.createdAt),
    updatedAt:
      plan.updatedAt instanceof Date
        ? plan.updatedAt.toISOString()
        : String(plan.updatedAt),
  };
}

function resolvePlanDate(raw?: string | null): string {
  if (!raw || raw === "today") return dhakaDateString();
  if (raw === "tomorrow") return dhakaTomorrowString();
  return raw;
}

export async function handleAddTask(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = addTaskSchema.parse(parseJsonBody(event));
  const planDate = resolvePlanDate(body.planDate);
  const col = await plans();
  const existing = await col.findOne({ ownerId: user.id, planDate });
  const now = new Date();

  let title = body.title.trim();
  if (body.startTime) {
    const prefix = body.startTime;
    if (!title.toLowerCase().startsWith(prefix.toLowerCase())) {
      title = `${prefix} ${title}`;
    }
  }

  if(!title||title.length>200||(existing?.tasks.length??0)>=30)return json(400,{error:"Use up to 30 tasks and 200 characters per title."},event);
  if(existing?.tasks.some(t=>t.title.trim().toLowerCase()===title.toLowerCase()))return json(409,{error:"This task already exists."},event);
  const newTask: StudyTaskDoc = {
    id: randomUUID(),
    title,
    tags: (body.tags ?? ["Personal"]) as TaskTag[],
    isFrog: Boolean(body.isFrog),
    firstFiveMinutes: body.firstFiveMinutes ?? null,
    completed: false,
    completedAt: null,
    uncertain: false,
    sortOrder: existing?.tasks?.length ?? 0,
  };

  let tasks = [...(existing?.tasks ?? [])];
  if (newTask.isFrog) {
    tasks = tasks.map((t) => ({ ...t, isFrog: false }));
  } else if (tasks.length === 0) {
    newTask.isFrog = true;
  }
  tasks.push(newTask);
  tasks = tasks.map((t, i) => ({ ...t, sortOrder: i }));

  const write=await col.updateOne(
    { ownerId: user.id, planDate,...(existing?{_id:existing._id,updatedAt:existing.updatedAt}:{updatedAt:{$exists:false}}) },
    {
      $set: {
        ownerId: user.id,
        planDate,
        confirmed: true,
        tasks,
        updatedAt: now,
        photoFileId: existing?.photoFileId ?? null,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: !existing },
  );
  if(!write.matchedCount&&!write.upsertedCount)return json(409,{error:"Plan changed. Refresh to retry."},event);

  const saved = await col.findOne({ ownerId: user.id, planDate });
  return json(
    200,
    { ok: true, plan: saved ? serializePlan(saved) : null, task: newTask },
    event,
  );
}

export async function handleListRoutines(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { productivity } = await loadProductivity(user.id);
  return json(200, { routines: productivity.routines }, event);
}

export async function handleUpsertRoutine(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = routineUpsertSchema.parse(parseJsonBody(event));
  const { col, productivity } = await loadProductivity(user.id);
  const now = new Date().toISOString();
  const id = body.id || randomUUID();
  const next = {
    id,
    name: body.name.trim(),
    tasks: body.tasks.map((t) => ({
      title: t.title.trim(),
      tags: t.tags,
      firstFiveMinutes: t.firstFiveMinutes ?? null,
      isFrog: Boolean(t.isFrog),
    })),
    updatedAt: now,
  };
  const routines = productivity.routines.filter((r) => r.id !== id);
  routines.unshift(next);
  productivity.routines = routines.slice(0, 20);
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true, routine: next }, event);
}

export async function handleDeleteRoutine(
  event: APIGatewayProxyEventV2,
  routineId: string,
) {
  const user = await requireUser(event);
  const { col, productivity } = await loadProductivity(user.id);
  productivity.routines = productivity.routines.filter((r) => r.id !== routineId);
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true }, event);
}

export async function handleApplyRoutine(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = parseJsonBody(event) as {
    routineId?: string;
    planDate?: string;
    merge?: boolean;
  };
  const routineId = String(body.routineId || "");
  const { productivity } = await loadProductivity(user.id);
  const routine = productivity.routines.find((r) => r.id === routineId);
  if (!routine) {
    return json(404, { error: "Routine not found" }, event);
  }
  const planDate = resolvePlanDate(body.planDate ?? "tomorrow");
  const col = await plans();
  const existing = await col.findOne({ ownerId: user.id, planDate });
  const now = new Date();
  const incoming: StudyTaskDoc[] = routine.tasks.map((t, i) => ({
    id: randomUUID(),
    title: t.title,
    tags: t.tags as TaskTag[],
    isFrog: Boolean(t.isFrog),
    firstFiveMinutes: t.firstFiveMinutes ?? null,
    completed: false,
    completedAt: null,
    uncertain: false,
    sortOrder: i,
  }));

  let tasks = body.merge === false ? incoming : [...(existing?.tasks ?? [])];
  if (body.merge !== false && existing?.tasks?.length) {
    const titles = new Set(
      existing.tasks.map((t) => t.title.trim().toLowerCase()),
    );
    for (const t of incoming) {
      if (titles.has(t.title.trim().toLowerCase())) continue;
      tasks.push(t);
      titles.add(t.title.trim().toLowerCase());
    }
  }
  if (!tasks.some((t) => t.isFrog) && tasks[0]) tasks[0].isFrog = true;
  let seenFrog = false;
  tasks = tasks.map((t, i) => {
    let isFrog = t.isFrog;
    if (isFrog) {
      if (seenFrog) isFrog = false;
      else seenFrog = true;
    }
    return { ...t, isFrog, sortOrder: i };
  });

  await col.updateOne(
    { ownerId: user.id, planDate },
    {
      $set: {
        ownerId: user.id,
        planDate,
        confirmed: false,
        tasks,
        updatedAt: now,
        photoFileId: existing?.photoFileId ?? null,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  const saved = await col.findOne({ ownerId: user.id, planDate });
  return json(
    200,
    {
      ok: true,
      plan: saved ? serializePlan(saved) : null,
      drafts: tasks.map((t) => ({
        clientId: t.id,
        title: t.title,
        tags: t.tags,
        isFrog: t.isFrog,
        firstFiveMinutes: t.firstFiveMinutes,
        uncertain: false,
      })),
    },
    event,
  );
}

export async function handleBrainDump(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = brainDumpSchema.parse(parseJsonBody(event));
  const text = body.text.trim();
  const modelId =
    process.env.BEDROCK_MAIL_MODEL_ID ||
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-haiku-4-5-20251001-v1:0";

  const system = `You turn a messy brain dump into a daily task list for a productivity app that fights procrastination.
Return ONLY JSON: {"tasks":[{"title":"...","tags":["Personal"],"isFrogCandidate":false,"firstFiveMinutes":"...","uncertain":false,"confidence":0.8}],"notes":"..."}.
Rules:
- Max 12 tasks. Prefer action verbs.
- Suggest firstFiveMinutes as a 2-minute start for hard tasks.
- Mark at most one isFrogCandidate (the hardest / most avoided task).
- tags only: Work, Gym, Language, Reading, Personal, HSC, Medical, Engineering.
- Keep titles under 120 chars. Preserve times if present.`;

  try {
    const client = new BedrockRuntimeClient({
      region: process.env.AWS_REGION || "us-east-1",
    });
    const response = await client.send(
      new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 1500,
          temperature: 0.2,
          system,
          messages: [
            {
              role: "user",
              content: [{ type: "text", text: `Brain dump:\n${text}` }],
            },
          ],
        }),
      }),
    );
    const raw = new TextDecoder().decode(response.body);
    const outer = JSON.parse(raw) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const modelText = outer.content?.find((c) => c.type === "text")?.text || "";
    const cleaned = modelText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const parsed = JSON.parse(
      start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned,
    );
    const result = extractResponseSchema.parse(parsed);
    const stamp = Date.now();
    let frog = false;
    const tasks = result.tasks.map((t, i) => {
      const isFrog = Boolean(t.isFrogCandidate) && !frog;
      if (isFrog) frog = true;
      return {
        clientId: `dump-${stamp}-${i}`,
        title: t.title.trim(),
        tags: t.tags,
        isFrog,
        firstFiveMinutes: t.firstFiveMinutes ?? "Open notes and do the first tiny step",
        uncertain: Boolean(t.uncertain),
        confidence: t.confidence,
      };
    });
    return json(
      200,
      { tasks, notes: result.notes, provider: "bedrock", modelId },
      event,
    );
  } catch (err) {
    console.error("[brain-dump]", err);
    // Fallback: split lines into tasks without AI
    const lines = text
      .split(/[\n;]+/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
      .filter((l) => l.length > 1)
      .slice(0, 12);
    const stamp = Date.now();
    const tasks = lines.map((title, i) => ({
      clientId: `dump-local-${stamp}-${i}`,
      title,
      tags: ["Personal"] as TaskTag[],
      isFrog: i === 0,
      firstFiveMinutes: "Start with two quiet minutes",
      uncertain: true,
    }));
    return json(
      200,
      {
        tasks,
        notes: "Sorted locally (AI unavailable).",
        provider: "local",
      },
      event,
    );
  }
}

export async function handleWeeklyReview(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const q = event.queryStringParameters || {};
  const today = dhakaDateString();
  const start =
    typeof q.weekStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.weekStart)
      ? q.weekStart
      : weekStartMonday(today);

  const days: string[] = [];
  const base = new Date(`${start}T12:00:00+06:00`);
  for (let i = 0; i < 7; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    days.push(d.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));
  }

  const planCol = await plans();
  const awardCol = await awards();
  const planRows = await planCol
    .find({ ownerId: user.id, planDate: { $in: days }, confirmed: true })
    .toArray();
  const awardRows = await awardCol
    .find({ ownerId: user.id, awardDate: { $in: days } })
    .toArray();

  const byDate = new Map(planRows.map((p) => [p.planDate, p]));
  const awardByDate = new Map(awardRows.map((a) => [a.awardDate, a]));

  let completed = 0;
  let total = 0;
  let frogDone = 0;
  let frogTotal = 0;
  const daySummaries = days.map((date) => {
    const plan = byDate.get(date);
    const tasks = plan?.tasks ?? [];
    const done = tasks.filter((t) => t.completed).length;
    const frog = tasks.find((t) => t.isFrog);
    completed += done;
    total += tasks.length;
    if (frog) {
      frogTotal += 1;
      if (frog.completed) frogDone += 1;
    }
    const unfinished = tasks.filter((t) => !t.completed).map((t) => t.title);
    return {
      date,
      taskCount: tasks.length,
      doneCount: done,
      frogTitle: frog?.title ?? null,
      frogDone: Boolean(frog?.completed),
      studyStar: Boolean(awardByDate.get(date)?.studyStar),
      unfinished,
    };
  });

  const avoided = daySummaries
    .flatMap((d) => d.unfinished)
    .reduce<Record<string, number>>((acc, title) => {
      const key = title.trim().toLowerCase();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
  const topAvoided = Object.entries(avoided)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([title, count]) => ({ title, count }));

  const pattern =
    frogTotal > 0 && frogDone / frogTotal >= 0.6
      ? "Frog-first is working — keep protecting the hard block early."
      : frogTotal > 0
        ? "Frogs were planned but often skipped — try a smaller Frog and a 2-minute start."
        : "Few Frogs this week — pick one hard task each night when you plan.";

  return json(
    200,
    {
      weekStart: start,
      days: daySummaries,
      totals: { completed, total, frogDone, frogTotal },
      topAvoided,
      pattern,
      wins: daySummaries
        .filter((d) => d.frogDone || d.studyStar)
        .map((d) => d.frogTitle || `${d.date} progress`)
        .filter(Boolean)
        .slice(0, 5),
    },
    event,
  );
}

export async function handleStreakRepair(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const today = dhakaDateString();
  const { col, productivity } = await loadProductivity(user.id);
  if (!productivity.comebackDates.includes(today)) {
    productivity.comebackDates = [...productivity.comebackDates, today].slice(
      -60,
    );
    await saveProductivity(col, user.id, productivity);
  }
  return json(
    200,
    {
      ok: true,
      message:
        "Comeback day unlocked. Pick a tiny Frog — Pip is proud you showed up.",
      comebackDate: today,
    },
    event,
  );
}

export async function handleListHabits(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { productivity } = await loadProductivity(user.id);
  const today = dhakaDateString();
  return json(
    200,
    {
      habits: productivity.habits.map((h) => ({
        ...h,
        checkedToday: Boolean(h.checks?.[today]),
      })),
      today,
    },
    event,
  );
}

export async function handleUpsertHabit(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = habitUpsertSchema.parse(parseJsonBody(event));
  const { col, productivity } = await loadProductivity(user.id);
  const id = body.id || randomUUID();
  const existing = productivity.habits.find((h) => h.id === id);
  const next = {
    id,
    title: body.title.trim(),
    checks: existing?.checks ?? {},
  };
  productivity.habits = [
    next,
    ...productivity.habits.filter((h) => h.id !== id),
  ].slice(0, 12);
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true, habit: next }, event);
}

export async function handleCheckHabit(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = habitCheckSchema.parse(parseJsonBody(event));
  const { col, productivity } = await loadProductivity(user.id);
  const today = dhakaDateString();
  const habit = productivity.habits.find((h) => h.id === body.habitId);
  if (!habit) return json(404, { error: "Habit not found" }, event);
  habit.checks = { ...(habit.checks || {}), [today]: body.checked };
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true, habit, today }, event);
}

export async function handleDeleteHabit(
  event: APIGatewayProxyEventV2,
  habitId: string,
) {
  const user = await requireUser(event);
  const { col, productivity } = await loadProductivity(user.id);
  productivity.habits = productivity.habits.filter((h) => h.id !== habitId);
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true }, event);
}

export async function handleListGoals(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { productivity } = await loadProductivity(user.id);
  return json(200, { goals: productivity.goals }, event);
}

export async function handleUpsertGoal(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = goalUpsertSchema.parse(parseJsonBody(event));
  const { col, productivity } = await loadProductivity(user.id);
  const id = body.id || randomUUID();
  const existing = productivity.goals.find((g) => g.id === id);
  const next = {
    id,
    title: body.title.trim(),
    targetNote: body.targetNote ?? existing?.targetNote ?? null,
    done: body.done ?? existing?.done ?? false,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  productivity.goals = [
    next,
    ...productivity.goals.filter((g) => g.id !== id),
  ].slice(0, 20);
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true, goal: next }, event);
}

export async function handleDeleteGoal(
  event: APIGatewayProxyEventV2,
  goalId: string,
) {
  const user = await requireUser(event);
  const { col, productivity } = await loadProductivity(user.id);
  productivity.goals = productivity.goals.filter((g) => g.id !== goalId);
  await saveProductivity(col, user.id, productivity);
  return json(200, { ok: true }, event);
}

export async function handleExport(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const q = event.queryStringParameters || {};
  const kind = q.kind === "money" ? "money" : "tasks";
  const month =
    typeof q.month === "string" && /^\d{4}-\d{2}$/.test(q.month)
      ? q.month
      : dhakaDateString().slice(0, 7);

  if (kind === "money") {
    const person =
      user.role === "emon" && q.person === "arin"
        ? "arin"
        : user.role === "emon"
          ? "emon"
          : user.role === "arin"
            ? "arin"
            : null;
    if (!person) {
      return json(403, { error: "Money export is for ledger accounts only." }, event);
    }
    const rows = await (
      await moneyTransactions()
    )
      .find({ person, monthKey: month })
      .sort({ date: 1 })
      .toArray();
    const header = "date,kind,category,ledger,amountTk,note,monthKey";
    const lines = rows.map((r) =>
      [
        r.date,
        r.kind,
        r.category,
        r.ledger === "credit_card" ? "credit_card" : "bank",
        r.amountTk,
        JSON.stringify(r.note ?? ""),
        r.monthKey,
      ].join(","),
    );
    const csv = [header, ...lines].join("\n");
    return json(
      200,
      { csv, filename: `money-${person}-${month}.csv`, kind },
      event,
    );
  }

  const start = `${month}-01`;
  const end = `${month}-31`;
  const planRows = await (
    await plans()
  )
    .find({
      ownerId: user.id,
      planDate: { $gte: start, $lte: end },
      confirmed: true,
    })
    .sort({ planDate: 1 })
    .toArray();
  const header = "date,title,tags,isFrog,completed,firstFiveMinutes";
  const lines: string[] = [];
  for (const plan of planRows) {
    for (const t of plan.tasks ?? []) {
      lines.push(
        [
          plan.planDate,
          JSON.stringify(t.title),
          JSON.stringify((t.tags || []).join("|")),
          t.isFrog ? "1" : "0",
          t.completed ? "1" : "0",
          JSON.stringify(t.firstFiveMinutes ?? ""),
        ].join(","),
      );
    }
  }
  const csv = [header, ...lines].join("\n");
  return json(
    200,
    { csv, filename: `tasks-${month}.csv`, kind },
    event,
  );
}

/** Patch first-five / frog meta without full re-confirm. */
export async function handlePatchTaskMeta(
  event: APIGatewayProxyEventV2,
  taskId: string,
) {
  const user = await requireUser(event);
  const body = z.object({
    title:z.string().trim().min(1).max(200).optional(),
    remove:z.boolean().optional(),restore:z.boolean().optional(),successor:z.string().optional(),
    firstFiveMinutes:z.string().max(200).nullable().optional(),isFrog:z.boolean().optional(),
  }).parse(parseJsonBody(event));
  const today=dhakaDateString();
  const col=await plans();
  if(body.restore){
    const plan=await col.findOne({ownerId:user.id,planDate:today,"lastRemoval.task.id":taskId});
    const removed=plan?.lastRemoval;
    if(!plan||!removed||removed.at.getTime()!==plan.updatedAt.getTime()||Date.now()-removed.at.getTime()>30000)
      return json(409,{error:"Undo expired or the checklist changed."},event);
    const tasks=plan.tasks.map(t=>removed.task.isFrog?{...t,isFrog:false}:t);
    tasks.splice(removed.index,0,removed.task);
    const restored=await col.updateOne({_id:plan._id,ownerId:user.id,updatedAt:removed.at,"lastRemoval.task.id":taskId},{$set:{tasks,updatedAt:new Date()},$unset:{lastRemoval:""}});
    return restored.modifiedCount?json(200,{ok:true},event):json(409,{error:"Checklist changed."},event);
  }
  let plan = await col.findOne({
    ownerId: user.id,
    planDate: today,
    "tasks.id": taskId,
  });
  if (!plan) {
    plan = await col.findOne({ ownerId: user.id, "tasks.id": taskId });
  }
  if (!plan) return json(404, { error: "Task not found" }, event);

  if (body.title !== undefined && (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200)) {
    return json(400,{error:"Enter a title up to 200 characters."},event);
  }
  if (body.title && plan.tasks.some(t => t.id !== taskId && t.title.trim().toLowerCase() === body.title!.trim().toLowerCase())) {
    return json(409,{error:"That task already exists."},event);
  }
  let tasks = plan.tasks.filter(t => body.remove !== true || t.id !== taskId).map((t) => {
    if (t.id !== taskId) return t;
    return {
      ...t,
      title: body.title?.trim() ?? t.title,
      firstFiveMinutes:
        body.firstFiveMinutes !== undefined
          ? body.firstFiveMinutes
          : t.firstFiveMinutes,
      isFrog: body.isFrog !== undefined ? body.isFrog : t.isFrog,
    };
  });
  if (body.isFrog === true) {
    tasks = tasks.map((t) =>
      t.id === taskId ? { ...t, isFrog: true } : { ...t, isFrog: false },
    );
  }

  if (tasks.length && !tasks.some(t => t.isFrog)) {
    const next = tasks.find(t=>t.id===body.successor)??tasks.find(t => !t.completed) ?? tasks[0]!;
    tasks = tasks.map(t => t === next ? {...t,isFrog:true} : t);
  }
  const now=new Date();
  const index=plan.tasks.findIndex(t=>t.id===taskId);
  const result = await col.updateOne(
    { _id: plan._id, ownerId:user.id, tasks:plan.tasks },
    { $set: { tasks, updatedAt: now,...(body.remove?{lastRemoval:{task:plan.tasks[index],index,at:now}}:{}) } },
  );
  if (!result.matchedCount) return json(409,{error:"Plan changed. Refresh and retry."},event);
  const score = computeScore(tasks);
  return json(200, { ok: true, tasks, score }, event);
}
