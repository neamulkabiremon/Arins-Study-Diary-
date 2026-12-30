import { randomUUID } from "crypto";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { ServerResponse } from "http";
import { z } from "zod";
import { requireUser, type AuthUser } from "../auth.js";
import {
  completeFrogReply,
  streamFrogReply,
  stripFrogActions,
  type FrogAttachment,
  type FrogMode,
  type FrogTurn,
} from "../bedrock/frog-chat.js";
import { generateFrogImage } from "../bedrock/frog-image.js";
import { improveFrogPrompt } from "../bedrock/frog-improve-prompt.js";
import {
  frogModelPublicInfo,
  listFrogModelsForClient,
  parseFrogModelTier,
  resolveFrogModelId,
  routeFrogModelTier,
  type FrogModelTier,
} from "../bedrock/frog-models.js";
import { dhakaTomorrowString } from "../dates.js";
import { corsHeaders, json, parseJsonBody } from "../http.js";
import {
  frogChatJobs,
  frogConversations,
  frogProjects,
  ObjectId,
} from "../mongo.js";
import type {
  FrogChatMessage,
  FrogConversationDoc,

  TaskTag,
} from "../types.js";

const attachmentSchema = z.object({
  kind: z.enum(["image", "text"]),
  name: z.string().trim().min(1).max(200),
  mimeType: z.string().max(100).optional(),
  data: z.string().min(1).max(14_000_000),
});

const chatBodySchema = z.object({
  conversationId: z.string().optional().nullable(),
  projectId: z.string().optional().nullable(),
  message: z.string().max(12_000).default(""),
  attachments: z.array(attachmentSchema).max(4).optional(),
  temporary: z.boolean().optional(),
  interviewPractice:z.boolean().optional(),
  regenerate: z.boolean().optional(),
  editMessageId: z.string().optional().nullable(),
  mode: z.enum(["general", "study", "french", "code"]).optional(),
  modelTier: z
    .enum(["auto", "light", "balanced", "strong", "max"])
    .optional(),
  useDiaryContext: z.boolean().optional(),
  diaryContext: z.string().max(8000).optional().nullable(),
});

const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  locked: z.boolean().optional(),
  projectId: z.string().nullable().optional(),
});

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  projectId: z.string().optional().nullable(),
});

const improvePromptSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  fullDraft: z.string().max(6000).optional(),
  mode: z.enum(["general", "study", "french", "code"]).optional(),
});

const TAG_SET = new Set<string>([
  "HSC",
  "Medical",
  "Engineering",
  "Work",
  "Gym",
  "Language",
  "Reading",
  "Personal",
]);

function serializeMessage(m: FrogChatMessage) {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    createdAt: m.createdAt.toISOString(),
  };
}

function serializeConversation(
  doc: FrogConversationDoc,
  opts?: { includeMessages?: boolean },
) {
  return {
    id: String(doc._id),
    title: doc.title,
    projectId: doc.projectId ?? null,
    pinned: Boolean(doc.pinned),
    archived: Boolean(doc.archived),
    locked: Boolean(doc.locked),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    messageCount: doc.messages.length,
    preview:
      [...doc.messages].reverse().find((m) => m.role === "user")?.content.slice(
        0,
        120,
      ) ?? "",
    ...(opts?.includeMessages
      ? { messages: doc.messages.map(serializeMessage) }
      : {}),
  };
}

async function loadOwnedProject(ownerId: string, projectId: string | null | undefined) {
  if (!projectId) return null;
  if (!ObjectId.isValid(projectId)) {
    throw Object.assign(new Error("Project not found"), { statusCode: 404 });
  }
  const col = await frogProjects();
  const doc = await col.findOne({ _id: new ObjectId(projectId), ownerId });
  if (!doc) {
    throw Object.assign(new Error("Project not found"), { statusCode: 404 });
  }
  return doc;
}

function titleFromMessage(message: string) {
  const cleaned = message.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New chat";
  if (cleaned.length <= 48) return cleaned;
  return `${cleaned.slice(0, 45)}…`;
}

async function loadOwnedConversation(ownerId: string, id: string) {
  if (!ObjectId.isValid(id)) {
    throw Object.assign(new Error("Conversation not found"), {
      statusCode: 404,
    });
  }
  const col = await frogConversations();
  const doc = await col.findOne({ _id: new ObjectId(id), ownerId });
  if (!doc) {
    throw Object.assign(new Error("Conversation not found"), {
      statusCode: 404,
    });
  }
  return { col, doc };
}

export async function handleListFrogConversations(
  event: APIGatewayProxyEventV2,
) {
  const user = await requireUser(event);
  const col = await frogConversations();
  const projectId = event.queryStringParameters?.projectId;
  const archivedParam = event.queryStringParameters?.archived;
  const filter: Record<string, unknown> = { ownerId: user.id };
  if (archivedParam === "1" || archivedParam === "true") {
    filter.archived = true;
  } else {
    filter.$and = [
      {
        $or: [{ archived: false }, { archived: { $exists: false } }],
      },
    ];
  }
  if (projectId === "none") {
    (filter.$and as Record<string, unknown>[]).push({
      $or: [{ projectId: null }, { projectId: { $exists: false } }],
    });
  } else if (projectId) {
    filter.projectId = projectId;
  }
  const rows = await col
    .find(filter)
    .sort({ pinned: -1, updatedAt: -1 })
    .limit(80)
    .toArray();
  return json(
    200,
    { conversations: rows.map((d) => serializeConversation(d)) },
    event,
  );
}

export async function handleCreateFrogConversation(
  event: APIGatewayProxyEventV2,
) {
  const user = await requireUser(event);
  const body = createConversationSchema.parse(parseJsonBody(event) ?? {});
  const title = body.title?.trim() || "New chat";
  const project = await loadOwnedProject(user.id, body.projectId);
  const now = new Date();
  const col = await frogConversations();
  const result = await col.insertOne({
    ownerId: user.id,
    projectId: project ? String(project._id) : null,
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  });
  return json(
    200,
    {
      conversation: serializeConversation(
        {
          _id: result.insertedId,
          ownerId: user.id,
          projectId: project ? String(project._id) : null,
          title,
          messages: [],
          createdAt: now,
          updatedAt: now,
        },
        { includeMessages: true },
      ),
    },
    event,
  );
}

export async function handleGetFrogConversation(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  const { doc } = await loadOwnedConversation(user.id, id);
  return json(
    200,
    { conversation: serializeConversation(doc, { includeMessages: true }) },
    event,
  );
}

export async function handleRenameFrogConversation(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  return handleUpdateFrogConversation(event, id);
}

export async function handleUpdateFrogConversation(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  const body = updateConversationSchema.parse(parseJsonBody(event) ?? {});
  const { col, doc } = await loadOwnedConversation(user.id, id);
  const now = new Date();

  if (doc.locked) {
    const onlyUnlock =
      body.locked === false &&
      body.title === undefined &&
      body.pinned === undefined &&
      body.archived === undefined &&
      body.projectId === undefined;
    if (!onlyUnlock) {
      throw Object.assign(new Error("Chat is locked — unlock it first"), {
        statusCode: 403,
      });
    }
  }

  const $set: Partial<FrogConversationDoc> = { updatedAt: now };
  if (body.title !== undefined) $set.title = body.title;
  if (body.pinned !== undefined) $set.pinned = body.pinned;
  if (body.archived !== undefined) $set.archived = body.archived;
  if (body.locked !== undefined) $set.locked = body.locked;
  if (body.projectId !== undefined) {
    if (body.projectId === null || body.projectId === "") {
      $set.projectId = null;
    } else {
      const project = await loadOwnedProject(user.id, body.projectId);
      if (!project) {
        throw Object.assign(new Error("Project not found"), { statusCode: 404 });
      }
      $set.projectId = String(project._id);
    }
  }

  await col.updateOne({ _id: doc._id }, { $set });
  return json(
    200,
    {
      conversation: serializeConversation(
        { ...doc, ...$set },
        { includeMessages: true },
      ),
    },
    event,
  );
}

export async function handleDeleteFrogConversation(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  const { col, doc } = await loadOwnedConversation(user.id, id);
  if (doc.locked) {
    throw Object.assign(new Error("Chat is locked — unlock it first"), {
      statusCode: 403,
    });
  }
  await col.deleteOne({ _id: doc._id });
  return json(200, { ok: true, id }, event);
}

type PreparedChat = {
  userId: string;
  col: Awaited<ReturnType<typeof frogConversations>> | null;
  conversationId: ObjectId | null;
  projectId: string | null;
  projectName: string | null;
  projectInstructions: string | null;
  title: string;
  history: FrogTurn[];
  userMessage: FrogChatMessage;
  isNew: boolean;
  temporary: boolean;
  regenerate: boolean;
  mode: FrogMode;
  diaryContext: string | null;
  memoryContext: string | null;
  /** When regenerating, replace last assistant instead of pushing user+assistant */
  replaceAssistantOnly: boolean;
  modelRequested: FrogModelTier;
  modelTier: Exclude<FrogModelTier, "auto">;
  modelId: string;
  modelFamily: string;
  modelLabel: string;
  modelCostLabel: string;
};

async function prepareChat(
  event: APIGatewayProxyEventV2,
): Promise<PreparedChat> {
  const user = await requireUser(event);
  const body = chatBodySchema.parse(parseJsonBody(event));
  return prepareChatForUser(user, body);
}

// The original Max profile is legacy. Limit this override to temporary study work.
function studyModel(tier: FrogModelTier, mode: FrogMode, temporary: boolean, fallback: string) {
  return temporary && mode === "study" && tier === "max"
    ? process.env.BEDROCK_STUDY_REVIEW_ID || "global.anthropic.claude-opus-4-6-v1"
    : fallback;
}

async function prepareChatForUser(
  user: AuthUser,
  body: z.infer<typeof chatBodySchema>,
): Promise<PreparedChat> {
  if(body.interviewPractice && !user.features.interview)throw Object.assign(new Error("Interview practice disabled"),{statusCode:403});
  const message = (body.message ?? "").trim();
  const attachments = (body.attachments ?? []) as FrogAttachment[];
  if (!message && attachments.length === 0 && !body.regenerate) {
    throw Object.assign(new Error("Message or attachment required"), {
      statusCode: 400,
    });
  }

  const mode = (body.mode ?? "general") as FrogMode;
  const diaryContext =
    body.useDiaryContext && body.diaryContext ? body.diaryContext : null;
  const { loadFrogMemoryContext } = await import("./frog-memory.js");
  const memoryContext = body.temporary && mode === "study" && !body.useDiaryContext
    ? null : await loadFrogMemoryContext(user.id);
  const temporary = Boolean(body.temporary);
  const now = new Date();
  const displayContent =
    message ||
    (attachments.length
      ? `[Attached ${attachments.map((a) => a.name).join(", ")}]`
      : "");

  const userMessage: FrogChatMessage = {
    id: randomUUID(),
    role: "user",
    content: displayContent,
    createdAt: now,
  };

  const userTurn: FrogTurn = {
    role: "user",
    content: message || "Please look at the attachment(s).",
    attachments: attachments.length ? attachments : undefined,
  };

  const modelRequested = parseFrogModelTier(body.modelTier);
  function pickModel(routeMessage: string) {
    const resolved =
      modelRequested === "auto"
        ? routeFrogModelTier({
            message: routeMessage,
            hasAttachments: attachments.length > 0,
            mode,
            regenerate: Boolean(body.regenerate),
          })
        : modelRequested;
    const info = frogModelPublicInfo(resolved);
    return {
      modelRequested,
      modelTier: resolved,
      modelId: studyModel(resolved, mode, temporary, resolveFrogModelId(resolved)),
      modelFamily: info.family,
      modelLabel: info.label,
      modelCostLabel: info.costLabel,
    };
  }

  async function projectFields(projectId: string | null | undefined) {
    const project = await loadOwnedProject(user.id, projectId);
    return {
      projectId: project ? String(project._id) : null,
      projectName: project?.name ?? null,
      projectInstructions: project?.instructions ?? null,
    };
  }

  if (temporary) {
    const pf = await projectFields(body.projectId);
    return {
      userId: user.id,
      col: null,
      conversationId: null,
      ...pf,
      title: titleFromMessage(displayContent),
      history: [userTurn],
      userMessage,
      isNew: true,
      temporary: true,
      regenerate: false,
      mode,
      diaryContext,
      memoryContext,
      replaceAssistantOnly: false,
      ...pickModel(message || displayContent),
    };
  }

  const col = await frogConversations();

  if (body.regenerate && body.conversationId) {
    const { doc } = await loadOwnedConversation(user.id, body.conversationId);
    const msgs = [...doc.messages];
    while (msgs.length && msgs[msgs.length - 1]!.role === "assistant") {
      msgs.pop();
    }
    const lastUser = [...msgs].reverse().find((m) => m.role === "user");
    if (!lastUser) {
      throw Object.assign(new Error("Nothing to regenerate"), {
        statusCode: 400,
      });
    }
    const history: FrogTurn[] = msgs.map((m) => ({
      role: m.role,
      content: m.content,
    }));
    await col.updateOne(
      { _id: doc._id },
      { $set: { messages: msgs, updatedAt: now } },
    );
    const pf = await projectFields(doc.projectId ?? body.projectId);
    return {
      userId: user.id,
      col,
      conversationId: doc._id!,
      ...pf,
      title: doc.title,
      history,
      userMessage: lastUser,
      isNew: false,
      temporary: false,
      regenerate: true,
      mode,
      diaryContext,
      memoryContext,
      replaceAssistantOnly: true,
      ...pickModel(lastUser.content),
    };
  }

  if (body.editMessageId && body.conversationId) {
    const { doc } = await loadOwnedConversation(user.id, body.conversationId);
    const idx = doc.messages.findIndex((m) => m.id === body.editMessageId);
    if (idx < 0 || doc.messages[idx]!.role !== "user") {
      throw Object.assign(new Error("Message not found"), { statusCode: 404 });
    }
    const kept = doc.messages.slice(0, idx);
    const edited: FrogChatMessage = {
      id: doc.messages[idx]!.id,
      role: "user",
      content: displayContent,
      createdAt: now,
    };
    const history: FrogTurn[] = [
      ...kept.map((m) => ({ role: m.role, content: m.content })),
      userTurn,
    ];
    await col.updateOne(
      { _id: doc._id },
      { $set: { messages: kept, updatedAt: now } },
    );
    const pf = await projectFields(doc.projectId ?? body.projectId);
    return {
      userId: user.id,
      col,
      conversationId: doc._id!,
      ...pf,
      title: doc.title === "New chat" ? titleFromMessage(displayContent) : doc.title,
      history,
      userMessage: edited,
      isNew: false,
      temporary: false,
      regenerate: false,
      mode,
      diaryContext,
      memoryContext,
      replaceAssistantOnly: false,
      ...pickModel(message || displayContent),
    };
  }

  if (body.conversationId) {
    const { doc } = await loadOwnedConversation(user.id, body.conversationId);
    const history: FrogTurn[] = [
      ...doc.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      userTurn,
    ];
    const pf = await projectFields(doc.projectId ?? body.projectId);
    return {
      userId: user.id,
      col,
      conversationId: doc._id!,
      ...pf,
      title: doc.title,
      history,
      userMessage,
      isNew: false,
      temporary: false,
      regenerate: false,
      mode,
      diaryContext,
      memoryContext,
      replaceAssistantOnly: false,
      ...pickModel(message || displayContent),
    };
  }

  const pf = await projectFields(body.projectId);
  const title = titleFromMessage(displayContent);
  const insert = await col.insertOne({
    ownerId: user.id,
    projectId: pf.projectId,
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  });
  return {
    userId: user.id,
    col,
    conversationId: insert.insertedId,
    ...pf,
    title,
    history: [userTurn],
    userMessage,
    isNew: true,
    temporary: false,
    regenerate: false,
    mode,
    diaryContext,
    memoryContext,
    replaceAssistantOnly: false,
    ...pickModel(message || displayContent),
  };
}

export async function handleListFrogModels(event: APIGatewayProxyEventV2) {
  await requireUser(event);
  return json(200, listFrogModelsForClient(), event);
}

/** Magic-wand: rewrite selected composer text + one prompt-engineering tip. */
export async function handleImproveFrogPrompt(event: APIGatewayProxyEventV2) {
  await requireUser(event);
  const body = improvePromptSchema.parse(parseJsonBody(event));
  try {
    const result = await improveFrogPrompt({
      text: body.text,
      fullDraft: body.fullDraft,
      mode: body.mode,
    });
    return json(200, result, event);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Improve failed";
    return json(502, { error: message }, event);
  }
}

type AppliedAction = {
  proposal?: {date:string;title:string;isFrog:boolean;tags:TaskTag[];firstFiveMinutes:string|null};
  type: string;
  ok: boolean;
  detail: string;
};

type FrogActionsResult = {
  applied: AppliedAction[];
  /** Markdown image blocks to append to the assistant reply */
  imageMarkdown: string[];
};

async function runFrogActions(
  userId: string,
  actionsJson: string | null,
): Promise<FrogActionsResult> {
  if (!actionsJson) return { applied: [], imageMarkdown: [] };
  let parsed: { actions?: unknown };
  try {
    parsed = JSON.parse(actionsJson) as { actions?: unknown };
  } catch {
    return {
      applied: [{ type: "parse", ok: false, detail: "Could not parse actions" }],
      imageMarkdown: [],
    };
  }
  const list = Array.isArray(parsed.actions) ? parsed.actions : [];
  const applied: AppliedAction[] = [];
  const imageMarkdown: string[] = [];
  let imagesMade = 0;

  for (const raw of list.slice(0, 8)) {
    const a = raw as {
      type?: string;
      title?: string;
      tags?: string[];
      isFrog?: boolean;
      firstFiveMinutes?: string | null;
      prompt?: string;
      aspectRatio?: string;
    };

    if (a.type === "generate_image") {
      const prompt = (a.prompt || a.title || "").trim();
      if (!prompt || imagesMade >= 1) {
        applied.push({
          type: "generate_image",
          ok: false,
          detail: imagesMade >= 1 ? "One image per reply max" : "Empty image prompt",
        });
        continue;
      }
      try {
        const img = await generateFrogImage({
          prompt,
          aspectRatio: a.aspectRatio,
        });
        imagesMade += 1;
        imageMarkdown.push(
          `![Generated image](data:${img.mimeType};base64,${img.base64})`,
        );
        applied.push({
          type: "generate_image",
          ok: true,
          detail: "Image generated",
        });
      } catch (err) {
        applied.push({
          type: "generate_image",
          ok: false,
          detail: err instanceof Error ? err.message : "Image generation failed",
        });
      }
      continue;
    }

    if (a.type !== "add_tomorrow_task" || !a.title?.trim()) {
      applied.push({
        type: String(a.type || "unknown"),
        ok: false,
        detail: "Unsupported or empty action",
      });
      continue;
    }
    const date=dhakaTomorrowString();
    const title=a.title.trim().slice(0,200);
    const tags=(Array.isArray(a.tags)?a.tags:[]).filter(t=>TAG_SET.has(t)).slice(0,5) as TaskTag[];
    applied.push({type:"add_tomorrow_task",ok:true,detail:"Proposed for "+date+": "+title,
      proposal:{date,title,tags,isFrog:a.isFrog===true,firstFiveMinutes:typeof a.firstFiveMinutes==="string"?a.firstFiveMinutes.slice(0,200):null}});
  }
  return { applied, imageMarkdown };
}

async function persistAssistant(
  prepared: PreparedChat,
  assistantText: string,
) {
  const now = new Date();
  const assistantMessage: FrogChatMessage = {
    id: randomUUID(),
    role: "assistant",
    content: assistantText,
    createdAt: now,
  };
  if (prepared.temporary || !prepared.col || !prepared.conversationId) {
    return assistantMessage;
  }
  await prepared.col.updateOne(
    { _id: prepared.conversationId },
    {
      $push: { messages: assistantMessage },
      $set: { updatedAt: now },
    },
  );
  return assistantMessage;
}

async function persistUserTurn(prepared: PreparedChat) {
  if (prepared.temporary || !prepared.col || !prepared.conversationId) return;
  if (prepared.replaceAssistantOnly) return;
  const now = new Date();
  await prepared.col.updateOne(
    { _id: prepared.conversationId },
    {
      $push: { messages: prepared.userMessage },
      $set: {
        updatedAt: now,
        ...(prepared.isNew ? { title: prepared.title } : {}),
      },
    },
  );
}

async function finishReply(
  prepared: PreparedChat,
  rawAssistant: string,
  opts?: { onImageStart?: () => void },
) {
  const { text, actionsJson } = stripFrogActions(rawAssistant);
  let display = text || rawAssistant.trim();
  if (
    actionsJson &&
    /"type"\s*:\s*"generate_image"/i.test(actionsJson)
  ) {
    opts?.onImageStart?.();
  }
  const { applied: actions, imageMarkdown } = await runFrogActions(
    prepared.userId,
    prepared.temporary && prepared.mode === "study" ? null : actionsJson,
  );
  if (imageMarkdown.length) {
    display = `${display.trim()}\n\n${imageMarkdown.join("\n\n")}`.trim();
  }
  const failedImage = actions.find(
    (a) => a.type === "generate_image" && !a.ok,
  );
  if (failedImage && !imageMarkdown.length) {
    display = `${display.trim()}\n\n*Image generation failed: ${failedImage.detail}*`.trim();
  }
  const assistantMessage = await persistAssistant(prepared, display);
  return {
    conversationId: prepared.conversationId
      ? String(prepared.conversationId)
      : `temp-${assistantMessage.id}`,
    title: prepared.title,
    projectId: prepared.projectId,
    message: serializeMessage(assistantMessage),
    userMessage: serializeMessage(prepared.userMessage),
    temporary: prepared.temporary,
    actions,
    model: {
      requested: prepared.modelRequested,
      tier: prepared.modelTier,
      family: prepared.modelFamily,
      label: prepared.modelLabel,
      costLabel: prepared.modelCostLabel,
      modelId: prepared.modelId,
    },
  };
}

function frogReplyOpts(prepared: PreparedChat) {
  const maxTokens =
    prepared.modelTier === "max"
      ? 8192
      : prepared.modelTier === "strong"
        ? 6144
        : 4096;
  return {
    mode: prepared.mode,
    diaryContext: prepared.diaryContext,
    memoryContext: prepared.memoryContext,
    projectName: prepared.projectName,
    projectInstructions: prepared.projectInstructions,
    modelId: prepared.modelId,
    temperature: prepared.temporary && prepared.mode === "study" ? 0.2 : 0.7,
    maxTokens,
  };
}

function applyModelTier(
  prepared: PreparedChat,
  tier: Exclude<FrogModelTier, "auto">,
) {
  const info = frogModelPublicInfo(tier);
  prepared.modelTier = tier;
  prepared.modelId = studyModel(tier, prepared.mode, prepared.temporary, info.modelId);
  prepared.modelFamily = info.family;
  prepared.modelLabel = info.label;
  prepared.modelCostLabel = info.costLabel;
}

function isModelUnavailableError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  return /end of its life|does not exist|not authorized|AccessDenied|ValidationException|ResourceNotFound/i.test(
    msg,
  );
}

/** Prefer requested tier; on EOL/access errors cascade Light→Balanced, Max→Strong→Balanced. */
async function runModelWithFallback(prepared: PreparedChat) {
  const cascade: Exclude<FrogModelTier, "auto">[] =
    prepared.modelTier === "max"
      ? ["max", "strong", "balanced"]
      : prepared.modelTier === "light"
        ? ["light", "balanced"]
        : prepared.modelTier === "strong"
          ? ["strong", "balanced"]
          : ["balanced"];

  let lastErr: unknown;
  for (const tier of cascade) {
    applyModelTier(prepared, tier);
    try {
      return await completeFrogReply(prepared.history, frogReplyOpts(prepared));
    } catch (err) {
      lastErr = err;
      if (!isModelUnavailableError(err)) throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Frog model unavailable");
}

type PreparedSnapshot = {
  userId: string;
  conversationId: string | null;
  projectId: string | null;
  projectName: string | null;
  projectInstructions: string | null;
  title: string;
  history: FrogTurn[];
  userMessage: {
    id: string;
    role: "user" | "assistant";
    content: string;
    createdAt: string;
  };
  isNew: boolean;
  temporary: boolean;
  regenerate: boolean;
  mode: FrogMode;
  diaryContext: string | null;
  memoryContext: string | null;
  replaceAssistantOnly: boolean;
  modelRequested: FrogModelTier;
  modelTier: Exclude<FrogModelTier, "auto">;
  modelId: string;
  modelFamily: string;
  modelLabel: string;
  modelCostLabel: string;
};

function snapshotPrepared(prepared: PreparedChat): PreparedSnapshot {
  return {
    userId: prepared.userId,
    conversationId: prepared.conversationId
      ? String(prepared.conversationId)
      : null,
    projectId: prepared.projectId,
    projectName: prepared.projectName,
    projectInstructions: prepared.projectInstructions,
    title: prepared.title,
    history: prepared.history,
    userMessage: {
      id: prepared.userMessage.id,
      role: prepared.userMessage.role,
      content: prepared.userMessage.content,
      createdAt: prepared.userMessage.createdAt.toISOString(),
    },
    isNew: prepared.isNew,
    temporary: prepared.temporary,
    regenerate: prepared.regenerate,
    mode: prepared.mode,
    diaryContext: prepared.diaryContext,
    memoryContext: prepared.memoryContext,
    replaceAssistantOnly: prepared.replaceAssistantOnly,
    modelRequested: prepared.modelRequested,
    modelTier: prepared.modelTier,
    modelId: prepared.modelId,
    modelFamily: prepared.modelFamily,
    modelLabel: prepared.modelLabel,
    modelCostLabel: prepared.modelCostLabel,
  };
}

async function restorePrepared(snap: PreparedSnapshot): Promise<PreparedChat> {
  const col = snap.temporary ? null : await frogConversations();
  return {
    userId: snap.userId,
    col,
    conversationId: snap.conversationId
      ? new ObjectId(snap.conversationId)
      : null,
    projectId: snap.projectId,
    projectName: snap.projectName,
    projectInstructions: snap.projectInstructions,
    title: snap.title,
    history: snap.history,
    userMessage: {
      id: snap.userMessage.id,
      role: snap.userMessage.role,
      content: snap.userMessage.content,
      createdAt: new Date(snap.userMessage.createdAt),
    },
    isNew: snap.isNew,
    temporary: snap.temporary,
    regenerate: snap.regenerate,
    mode: snap.mode,
    diaryContext: snap.diaryContext,
    memoryContext: snap.memoryContext,
    replaceAssistantOnly: snap.replaceAssistantOnly,
    modelRequested: snap.modelRequested,
    modelTier: snap.modelTier,
    modelId: snap.modelId,
    modelFamily: snap.modelFamily,
    modelLabel: snap.modelLabel,
    modelCostLabel: snap.modelCostLabel,
  };
}

async function runPreparedChat(prepared: PreparedChat) {
  const raw = await runModelWithFallback(prepared);
  return finishReply(prepared, raw);
}

async function enqueueFrogJob(prepared: PreparedChat) {
  const jobs = await frogChatJobs();
  const now = new Date();
  const insert = await jobs.insertOne({
    ownerId: prepared.userId,
    status: "queued",
    prepared: snapshotPrepared(prepared) as unknown as Record<string, unknown>,
    result: null,
    error: null,
    createdAt: now,
    updatedAt: now,
  });
  const jobId = String(insert.insertedId);
  const fn = process.env.AWS_LAMBDA_FUNCTION_NAME;
  if (!fn) {
    await processFrogChatJob(jobId);
    const done = await jobs.findOne({ _id: insert.insertedId });
    if (done?.status === "done" && done.result) return { inline: done.result };
    throw Object.assign(new Error(done?.error || "Frog AI failed"), {
      statusCode: 502,
    });
  }
  const { LambdaClient, InvokeCommand } = await import(
    "@aws-sdk/client-lambda"
  );
  const client = new LambdaClient({});
  await client.send(
    new InvokeCommand({
      FunctionName: fn,
      Qualifier: "live",
      InvocationType: "Event",
      Payload: Buffer.from(
        JSON.stringify({ source: "frogoday.frog-job", jobId }),
      ),
    }),
  );
  return { inline: null, jobId };
}

export async function processFrogChatJob(jobId: string) {
  if (!ObjectId.isValid(jobId)) return;
  const jobs = await frogChatJobs();
  const claimed = await jobs.findOneAndUpdate(
    { _id: new ObjectId(jobId), status: { $in: ["queued", "running"] } },
    { $set: { status: "running", updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!claimed) return;
  try {
    const prepared = await restorePrepared(
      claimed.prepared as unknown as PreparedSnapshot,
    );
    const result = await runPreparedChat(prepared);
    await jobs.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: "done",
          result: result as unknown as Record<string, unknown>,
          error: null,
          updatedAt: new Date(),
        },
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Frog AI failed";
    await jobs.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: "error",
          error: message,
          updatedAt: new Date(),
        },
      },
    );
  }
}

export async function handleGetFrogChatJob(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireUser(event);
  if (!ObjectId.isValid(id)) {
    return json(404, { error: "Job not found" }, event);
  }
  const jobs = await frogChatJobs();
  const job = await jobs.findOne({ _id: new ObjectId(id), ownerId: user.id });
  if (!job) return json(404, { error: "Job not found" }, event);
  return json(
    200,
    {
      jobId: String(job._id),
      status: job.status,
      result: job.status === "done" ? job.result : null,
      error: job.status === "error" ? job.error : null,
    },
    event,
  );
}

/** Lambda-safe chat: persist the prompt, then finish in a worker so API GW 30s cannot drop long replies. */
export async function handleFrogChat(event: APIGatewayProxyEventV2) {
  const prepared = await prepareChat(event);
  await persistUserTurn(prepared);
  const enqueued = await enqueueFrogJob(prepared);
  if (enqueued.inline) {
    return json(200, enqueued.inline, event);
  }
  return json(
    202,
    {
      pending: true,
      jobId: enqueued.jobId,
      conversationId: prepared.conversationId
        ? String(prepared.conversationId)
        : `temp-${prepared.userMessage.id}`,
      title: prepared.title,
      projectId: prepared.projectId,
      userMessage: serializeMessage(prepared.userMessage),
      temporary: prepared.temporary,
      model: {
        requested: prepared.modelRequested,
        tier: prepared.modelTier,
        family: prepared.modelFamily,
        label: prepared.modelLabel,
        costLabel: prepared.modelCostLabel,
        modelId: prepared.modelId,
      },
    },
    event,
  );
}

function writeSse(res: ServerResponse, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function streamFrogChatLocal(
  event: APIGatewayProxyEventV2,
  res: ServerResponse,
) {
  const origin = event.headers?.origin ?? event.headers?.Origin;
  const headers = corsHeaders(origin);
  res.statusCode = 200;
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === "content-type") continue;
    res.setHeader(k, v);
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  try {
    const prepared = await prepareChat(event);
    await persistUserTurn(prepared);

    let full = "";
    const streamCascade: Exclude<FrogModelTier, "auto">[] =
      prepared.modelTier === "max"
        ? ["max", "strong", "balanced"]
        : prepared.modelTier === "light"
          ? ["light", "balanced"]
          : prepared.modelTier === "strong"
            ? ["strong", "balanced"]
            : ["balanced"];

    let streamed = false;
    let lastStreamErr: unknown;
    for (const tier of streamCascade) {
      applyModelTier(prepared, tier);
      if (streamed) break;
      try {
        writeSse(res, "meta", {
          conversationId: prepared.conversationId
            ? String(prepared.conversationId)
            : `temp-${prepared.userMessage.id}`,
          title: prepared.title,
          projectId: prepared.projectId,
          userMessage: serializeMessage(prepared.userMessage),
          temporary: prepared.temporary,
          model: {
            requested: prepared.modelRequested,
            tier: prepared.modelTier,
            family: prepared.modelFamily,
            label: prepared.modelLabel,
            costLabel: prepared.modelCostLabel,
            modelId: prepared.modelId,
          },
        });
        for await (const token of streamFrogReply(
          prepared.history,
          frogReplyOpts(prepared),
        )) {
          full += token;
          streamed = true;
          writeSse(res, "token", { text: token });
        }
        break;
      } catch (streamErr) {
        lastStreamErr = streamErr;
        if (full.length > 0 || !isModelUnavailableError(streamErr)) {
          throw streamErr;
        }
      }
    }
    if (!streamed && lastStreamErr) throw lastStreamErr;

    if (!full.trim()) throw new Error("Frog AI returned an empty reply");

    const result = await finishReply(prepared, full, {
      onImageStart: () => {
        writeSse(res, "image", { status: "generating" });
      },
    });
    writeSse(res, "done", result);
    res.end();
  } catch (err) {
    const statusCode =
      typeof err === "object" &&
      err !== null &&
      "statusCode" in err &&
      typeof (err as { statusCode: unknown }).statusCode === "number"
        ? (err as { statusCode: number }).statusCode
        : 500;
    const message = err instanceof Error ? err.message : "Server error";
    if (!res.headersSent) {
      res.statusCode = statusCode;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: message }));
      return;
    }
    writeSse(res, "error", { error: message, statusCode });
    res.end();
  }
}
