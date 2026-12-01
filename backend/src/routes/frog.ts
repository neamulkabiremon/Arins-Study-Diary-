import { randomUUID } from "crypto";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { ServerResponse } from "http";
import { z } from "zod";
import { requireUser } from "../auth.js";
import {
  completeFrogReply,
  streamFrogReply,
  type FrogTurn,
} from "../bedrock/frog-chat.js";
import { corsHeaders, json, parseJsonBody } from "../http.js";
import { frogConversations, ObjectId } from "../mongo.js";
import type { FrogChatMessage, FrogConversationDoc } from "../types.js";

const chatBodySchema = z.object({
  conversationId: z.string().optional().nullable(),
  message: z.string().trim().min(1).max(12_000),
});

const renameSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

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

function titleFromMessage(message: string) {
  const cleaned = message.replace(/\s+/g, " ").trim();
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
  const rows = await col
    .find({ ownerId: user.id })
    .sort({ updatedAt: -1 })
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
  const body = parseJsonBody<{ title?: string }>(event);
  const title =
    typeof body?.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : "New chat";
  const now = new Date();
  const col = await frogConversations();
  const result = await col.insertOne({
    ownerId: user.id,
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
  const user = await requireUser(event);
  const { title } = renameSchema.parse(parseJsonBody(event));
  const { col, doc } = await loadOwnedConversation(user.id, id);
  const now = new Date();
  await col.updateOne(
    { _id: doc._id },
    { $set: { title, updatedAt: now } },
  );
  return json(
    200,
    {
      conversation: serializeConversation(
        { ...doc, title, updatedAt: now },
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
  await col.deleteOne({ _id: doc._id });
  return json(200, { ok: true, id }, event);
}

type PreparedChat = {
  col: Awaited<ReturnType<typeof frogConversations>>;
  conversationId: ObjectId;
  title: string;
  history: FrogTurn[];
  userMessage: FrogChatMessage;
  isNew: boolean;
};

async function prepareChat(
  event: APIGatewayProxyEventV2,
): Promise<PreparedChat> {
  const user = await requireUser(event);
  const { conversationId, message } = chatBodySchema.parse(
    parseJsonBody(event),
  );
  const col = await frogConversations();
  const now = new Date();
  const userMessage: FrogChatMessage = {
    id: randomUUID(),
    role: "user",
    content: message,
    createdAt: now,
  };

  if (conversationId) {
    const { doc } = await loadOwnedConversation(user.id, conversationId);
    const history: FrogTurn[] = [
      ...doc.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      { role: "user", content: message },
    ];
    return {
      col,
      conversationId: doc._id!,
      title: doc.title,
      history,
      userMessage,
      isNew: false,
    };
  }

  const title = titleFromMessage(message);
  const insert = await col.insertOne({
    ownerId: user.id,
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  });
  return {
    col,
    conversationId: insert.insertedId,
    title,
    history: [{ role: "user", content: message }],
    userMessage,
    isNew: true,
  };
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
  await prepared.col.updateOne(
    { _id: prepared.conversationId },
    {
      $push: { messages: { $each: [prepared.userMessage, assistantMessage] } },
      $set: {
        updatedAt: now,
        ...(prepared.isNew ? { title: prepared.title } : {}),
      },
    },
  );
  return assistantMessage;
}

/** Lambda-safe buffered chat. */
export async function handleFrogChat(event: APIGatewayProxyEventV2) {
  const prepared = await prepareChat(event);
  const assistantText = await completeFrogReply(prepared.history);
  const assistantMessage = await persistAssistant(prepared, assistantText);
  return json(
    200,
    {
      conversationId: String(prepared.conversationId),
      title: prepared.title,
      message: serializeMessage(assistantMessage),
      userMessage: serializeMessage(prepared.userMessage),
    },
    event,
  );
}

function writeSse(
  res: ServerResponse,
  event: string,
  data: unknown,
) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Local-only SSE stream. Writes CORS + SSE headers, streams tokens, persists at end.
 */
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
    writeSse(res, "meta", {
      conversationId: String(prepared.conversationId),
      title: prepared.title,
      userMessage: serializeMessage(prepared.userMessage),
    });

    let full = "";
    for await (const token of streamFrogReply(prepared.history)) {
      full += token;
      writeSse(res, "token", { text: token });
    }

    if (!full.trim()) {
      throw new Error("Frog AI returned an empty reply");
    }

    const assistantMessage = await persistAssistant(prepared, full);
    writeSse(res, "done", {
      conversationId: String(prepared.conversationId),
      title: prepared.title,
      message: serializeMessage(assistantMessage),
    });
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
