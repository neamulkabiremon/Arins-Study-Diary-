import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { awards, plans } from "../mongo.js";
import { computeScore } from "../scoring.js";
import { toggleTaskSchema } from "../schema.js";

export async function handleToggleTask(
  event: APIGatewayProxyEventV2,
  taskId: string,
) {
  const user = await requireUser(event);
  const parsed = toggleTaskSchema.parse(parseJsonBody(event));
  const col = await plans();

  // Prefer today's plan when the same task id could theoretically appear
  // in more than one day (defensive); still match by task id.
  const { dhakaDateString } = await import("../dates.js");
  const today = dhakaDateString();
  let plan = await col.findOne({
    ownerId: user.id,
    planDate: today,
    "tasks.id": taskId,
  });
  if (!plan) {
    plan = await col.findOne({
      ownerId: user.id,
      "tasks.id": taskId,
    });
  }
  if (!plan) {
    return json(404, { error: "Task not found" }, event);
  }

  const previous=await col.findOneAndUpdate(
    {_id:plan._id,ownerId:user.id,"tasks.id":taskId},
    {$set:{"tasks.$.completed":parsed.completed,"tasks.$.completedAt":parsed.completed?new Date():null,updatedAt:new Date()}},
    {returnDocument:"before"});
  if(!previous)return json(409,{error:"Task changed. Refresh the plan."},event);
  plan=previous;
  const tasks=plan.tasks.map(t=>t.id===taskId?{...t,completed:parsed.completed,completedAt:parsed.completed?new Date():null}:t);

  // Recompute day score from ALL tasks — check raises pts, uncheck lowers pts
  // (Nightly tick applies −50 if completed < 3; daytime stays live progress.)
  const prevTasks = plan.tasks;
  const scoreBefore = computeScore(prevTasks);
  const score = computeScore(tasks);
  const dayScore = Math.round(score.total * 100) / 100;
  const scoreDelta =
    Math.round((score.total - scoreBefore.total) * 100) / 100;
  const toggled = tasks.find((t) => t.id === taskId);
  const awardCol = await awards();
  await awardCol.updateOne(
    { ownerId: user.id, awardDate: plan.planDate },
    {
      $set: {
        ownerId: user.id,
        awardDate: plan.planDate,
        score: dayScore,
        studyStar: score.studyStar,
        fullPlan: score.fullPlan,
        lowCompletionPenalty: 0,
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );

  const { getWallet } = await import("../wallet.js");
  const wallet = await getWallet(user.id);

  // Personalized congratulations when the full day list is cleared
  if (parsed.completed && score.fullPlan) {
    const frog = tasks.find((t) => t.isFrog);
    void import("../mail/reminders.js")
      .then(({ sendDayCompleteMail }) =>
        sendDayCompleteMail({
          ownerId: user.id,
          planDate: plan.planDate,
          pointsEarned: dayScore,
          frogTitle: frog?.title ?? null,
          taskTitles: tasks.map((t) => t.title),
        }),
      )
      .catch((err) =>
        console.error("[mail] day-complete send failed", err),
      );
  }

  return json(
    200,
    {
      ok: true,
      planDate: plan.planDate,
      completed: parsed.completed,
      taskId,
      taskTitle: toggled?.title ?? null,
      isFrog: Boolean(toggled?.isFrog),
      scoreDelta,
      score: {
        ...score,
        total: dayScore,
        completedCount: score.completedCount,
        totalCount: score.totalCount,
      },
      wallet,
    },
    event,
  );
}
