import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { ObjectId } from "mongodb";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { frogMemories } from "../mongo.js";
import { frogMemorySchema } from "../schema.js";

const MAX_MEMORIES = 40;

export async function handleListFrogMemories(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const rows = await (await frogMemories())
    .find({ ownerId: user.id })
    .sort({ pinned: -1, updatedAt: -1 })
    .limit(MAX_MEMORIES)
    .toArray();
  return json(
    200,
    {
      memories: rows.map((r) => ({
        id: String(r._id),
        kind: r.kind,
        text: r.text,
        pinned: Boolean(r.pinned),
        updatedAt: r.updatedAt.toISOString(),
      })),
    },
    event,
  );
}

export async function handleCreateFrogMemory(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = frogMemorySchema.parse(parseJsonBody(event));
  const col = await frogMemories();
  const count = await col.countDocuments({ ownerId: user.id });
  if (count >= MAX_MEMORIES) {
    return json(
      400,
      { error: `Max ${MAX_MEMORIES} Frog memories — delete one first.` },
      event,
    );
  }
  const now = new Date();
  const result = await col.insertOne({
    ownerId: user.id,
    kind: body.kind,
    text: body.text.trim(),
    pinned: Boolean(body.pinned),
    createdAt: now,
    updatedAt: now,
  });
  return json(
    201,
    {
      ok: true,
      memory: {
        id: String(result.insertedId),
        kind: body.kind,
        text: body.text.trim(),
        pinned: Boolean(body.pinned),
        updatedAt: now.toISOString(),
      },
    },
    event,
  );
}

export async function handleDeleteFrogMemory(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  let _id: ObjectId;
  try {
    _id = ObjectId.createFromHexString(id);
  } catch {
    return json(400, { error: "Invalid memory id" }, event);
  }
  const result = await (await frogMemories()).deleteOne({
    _id,
    ownerId: user.id,
  });
  if (!result.deletedCount) {
    return json(404, { error: "Memory not found" }, event);
  }
  return json(200, { ok: true }, event);
}

/** Compact block for Frog system prompt (pinned first + soft week patterns). */
export async function loadFrogMemoryContext(ownerId: string): Promise<string | null> {
  const rows = await (await frogMemories())
    .find({ ownerId })
    .sort({ pinned: -1, updatedAt: -1 })
    .limit(12)
    .toArray();

  const parts: string[] = [];
  if (rows.length) {
    const lines = rows.map((r) => `- [${r.kind}] ${r.text.trim()}`);
    parts.push(
      `Long-term memory about this person (trust these facts; do not invent beyond them):\n${lines.join("\n")}`,
    );
  }

  try {
    const { dhakaDateString, weekStartMonday } = await import("../dates.js");
    const { plans } = await import("../mongo.js");
    const today = dhakaDateString();
    const weekStart = weekStartMonday(today);
    const weekPlans = await (await plans())
      .find({
        ownerId,
        planDate: { $gte: weekStart, $lte: today },
        confirmed: true,
      })
      .project({ tasks: 1 })
      .toArray();
    const tagMiss = new Map<string, number>();
    for (const p of weekPlans) {
      for (const t of p.tasks ?? []) {
        if (t.completed) continue;
        for (const tag of t.tags ?? []) {
          tagMiss.set(tag, (tagMiss.get(tag) || 0) + 1);
        }
      }
    }
    const weak = [...tagMiss.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    if (weak.length) {
      parts.push(
        `This week’s incomplete tags (gentle accountability, not shame): ${weak
          .map(([tag, n]) => `${tag}×${n}`)
          .join(", ")}. Suggest a short focused block when relevant.`,
      );
    }
  } catch {
    /* non-fatal */
  }

  return parts.length ? parts.join("\n\n") : null;
}
