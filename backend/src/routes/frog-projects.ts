import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { frogConversations, frogProjects, ObjectId } from "../mongo.js";
import type { FrogProjectDoc } from "../types.js";

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  instructions: z.string().max(8000).optional().nullable(),
  icon: z.string().max(8).optional().nullable(),
  pinned: z.boolean().optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  instructions: z.string().max(8000).optional().nullable(),
  icon: z.string().max(8).optional().nullable(),
  pinned: z.boolean().optional(),
});

function serialize(doc: FrogProjectDoc) {
  return {
    id: String(doc._id),
    name: doc.name,
    instructions: doc.instructions || "",
    pinned: Boolean(doc.pinned),
    icon: doc.icon ?? "📁",
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function loadOwned(ownerId: string, id: string) {
  if (!ObjectId.isValid(id)) {
    throw Object.assign(new Error("Project not found"), { statusCode: 404 });
  }
  const col = await frogProjects();
  const doc = await col.findOne({ _id: new ObjectId(id), ownerId });
  if (!doc) {
    throw Object.assign(new Error("Project not found"), { statusCode: 404 });
  }
  return { col, doc };
}

export async function handleListFrogProjects(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const col = await frogProjects();
  const rows = await col
    .find({ ownerId: user.id })
    .sort({ pinned: -1, updatedAt: -1 })
    .limit(60)
    .toArray();
  return json(200, { projects: rows.map(serialize) }, event);
}

export async function handleCreateFrogProject(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = createSchema.parse(parseJsonBody(event) ?? {});
  const now = new Date();
  const col = await frogProjects();
  const doc: FrogProjectDoc = {
    ownerId: user.id,
    name: body.name,
    instructions: body.instructions?.trim() || "",
    pinned: Boolean(body.pinned),
    icon: body.icon?.trim() || "📁",
    createdAt: now,
    updatedAt: now,
  };
  const result = await col.insertOne(doc);
  return json(
    200,
    { project: serialize({ ...doc, _id: result.insertedId }) },
    event,
  );
}

export async function handleGetFrogProject(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  const { doc } = await loadOwned(user.id, id);
  return json(200, { project: serialize(doc) }, event);
}

export async function handleUpdateFrogProject(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  const body = updateSchema.parse(parseJsonBody(event) ?? {});
  const { col, doc } = await loadOwned(user.id, id);
  const now = new Date();
  const $set: Partial<FrogProjectDoc> = { updatedAt: now };
  if (body.name !== undefined) $set.name = body.name;
  if (body.instructions !== undefined) {
    $set.instructions = body.instructions?.trim() || "";
  }
  if (body.icon !== undefined) $set.icon = body.icon?.trim() || "📁";
  if (body.pinned !== undefined) $set.pinned = body.pinned;
  await col.updateOne({ _id: doc._id }, { $set });
  return json(
    200,
    { project: serialize({ ...doc, ...$set }) },
    event,
  );
}

export async function handleDeleteFrogProject(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  const { col, doc } = await loadOwned(user.id, id);
  await col.deleteOne({ _id: doc._id });
  // Detach chats — keep history, clear project link
  const chats = await frogConversations();
  await chats.updateMany(
    { ownerId: user.id, projectId: id },
    { $set: { projectId: null, updatedAt: new Date() } },
  );
  return json(200, { ok: true, id }, event);
}
