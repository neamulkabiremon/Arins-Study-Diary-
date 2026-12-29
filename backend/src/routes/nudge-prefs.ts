import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, users } from "../mongo.js";
import { nudgePrefsSchema } from "../schema.js";

export function resolveNudgePrefs(
  raw?: {
    pauseTaskUntil?:string; quietStart?: string;
    quietEnd?: string;
    penalties?: boolean; taskEmail?: boolean;
    shareTasks?: boolean;
    shareNotebook?: boolean;

    planConfirmEmail?: boolean;
    partnerNudgeOptIn?: boolean;
    dayPartEmail?: boolean;
  } | null,
) {
  return {
    pauseTaskUntil: raw?.pauseTaskUntil ?? "",
    quietStart: raw?.quietStart ?? "",
    quietEnd: raw?.quietEnd ?? "",
    penalties:raw?.penalties === true,
    taskEmail: raw?.taskEmail !== false,
    shareTasks: raw?.shareTasks === true,
    shareNotebook: raw?.shareNotebook === true,
    planConfirmEmail: raw?.planConfirmEmail !== false,
    partnerNudgeOptIn: raw?.partnerNudgeOptIn === true,
    dayPartEmail: raw?.dayPartEmail !== false,
  };
}

export async function handleGetNudgePrefs(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const doc = await (await users()).findOne({ _id: new ObjectId(user.id) });
  return json(200, { prefs: resolveNudgePrefs(doc?.nudgePrefs) }, event);
}

export async function handleSetNudgePrefs(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = nudgePrefsSchema.parse(parseJsonBody(event));
  const col = await users();
  const doc = await col.findOne({ _id: new ObjectId(user.id) });
  const next = {
    ...resolveNudgePrefs(doc?.nudgePrefs),
    ...Object.fromEntries(
      Object.entries(body).filter(([, v]) => v !== undefined),
    ),
  };
  await col.updateOne(
    { _id: new ObjectId(user.id) },
    { $set: { nudgePrefs: next } },
  );
  return json(200, { ok: true, prefs: next }, event);
}
