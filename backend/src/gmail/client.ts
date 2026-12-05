const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export function googleClientConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    "https://arins-study-diary.vercel.app/api/auth/gmail/callback";
  if (!clientId || !clientSecret) {
    throw Object.assign(
      new Error("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured on API."),
      { statusCode: 500 },
    );
  }
  return { clientId, clientSecret, redirectUri };
}

export function buildGoogleAuthUrl(state: string): string {
  const { clientId, redirectUri } = googleClientConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/gmail.readonly",
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function exchangeCodeForTokens(code: string): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
}> {
  const { clientId, clientSecret, redirectUri } = googleClientConfig();
  const res = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw Object.assign(
      new Error(String(data.error_description || data.error || "OAuth exchange failed")),
      { statusCode: 400 },
    );
  }
  return data as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };
}

export async function refreshAccessToken(refreshToken: string): Promise<{
  access_token: string;
  expires_in: number;
}> {
  const { clientId, clientSecret } = googleClientConfig();
  const res = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw Object.assign(
      new Error(String(data.error_description || data.error || "Token refresh failed")),
      { statusCode: 401 },
    );
  }
  return data as { access_token: string; expires_in: number };
}

async function gmailGet<T>(accessToken: string, path: string): Promise<T> {
  const res = await fetch(`${GMAIL_API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    const raw = data.error?.message || `Gmail API ${res.status}`;
    const quota =
      res.status === 429 ||
      /quota exceeded|rate limit|units per minute/i.test(raw);
    throw Object.assign(
      new Error(
        quota
          ? "Gmail rate limit — too many reads in one minute. Wait about a minute, then Sync again."
          : raw,
      ),
      { statusCode: quota ? 429 : res.status },
    );
  }
  return data;
}

export async function gmailProfile(accessToken: string) {
  return gmailGet<{ emailAddress: string }>(accessToken, "/profile");
}

export async function resolveLabelId(
  accessToken: string,
  labelName: string,
): Promise<string> {
  const data = await gmailGet<{
    labels?: { id: string; name: string }[];
  }>(accessToken, "/labels");
  const hit = (data.labels || []).find(
    (l) => l.name.toLowerCase() === labelName.toLowerCase(),
  );
  if (!hit) {
    throw Object.assign(
      new Error(
        `Gmail label "${labelName}" not found. Create it and filter bank mail into it first.`,
      ),
      { statusCode: 400 },
    );
  }
  return hit.id;
}

export async function listLabelMessages(
  accessToken: string,
  labelName: string,
  maxResults = 100,
): Promise<{ id: string; threadId: string }[]> {
  const labelId = await resolveLabelId(accessToken, labelName);
  const out: { id: string; threadId: string }[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      labelIds: labelId,
      maxResults: String(Math.min(100, maxResults - out.length)),
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await gmailGet<{
      messages?: { id: string; threadId: string }[];
      nextPageToken?: string;
    }>(accessToken, `/messages?${params}`);
    out.push(...(data.messages || []));
    pageToken = data.nextPageToken;
  } while (pageToken && out.length < maxResults);
  return out;
}

type GmailPayload = {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayload[];
  headers?: { name: string; value: string }[];
};

function decodeB64Url(data: string): string {
  const pad = data.length % 4 === 0 ? "" : "=".repeat(4 - (data.length % 4));
  const b64 = (data + pad).replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(b64, "base64").toString("utf8");
}

function collectText(payload?: GmailPayload): string {
  if (!payload) return "";
  const chunks: string[] = [];
  if (payload.body?.data) {
    chunks.push(decodeB64Url(payload.body.data));
  }
  for (const part of payload.parts || []) {
    if (
      part.mimeType === "text/plain" ||
      part.mimeType === "text/html" ||
      part.mimeType?.startsWith("multipart/")
    ) {
      chunks.push(collectText(part));
    }
  }
  return chunks.join("\n");
}

function header(payload: GmailPayload | undefined, name: string): string {
  const h = payload?.headers?.find(
    (x) => x.name.toLowerCase() === name.toLowerCase(),
  );
  return h?.value || "";
}

export async function getMessage(
  accessToken: string,
  id: string,
): Promise<{
  id: string;
  subject: string;
  from: string;
  body: string;
  internalDateIso: string;
}> {
  const data = await gmailGet<{
    id: string;
    internalDate?: string;
    payload?: GmailPayload;
  }>(accessToken, `/messages/${id}?format=full`);
  const ms = Number(data.internalDate || Date.now());
  const rawBody = collectText(data.payload);
  const body = rawBody
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#44;/gi, ",")
    .replace(/&comma;/gi, ",")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[\u066C\u201A\u060C\uFF0C]/g, ",")
    .replace(/[\u00A0\u202F\u2007]/g, " ")
    // Keep thousand groups glued: "9, 958" / "9 958" near amounts
    .replace(/(\d)\s*,\s*(\d{3})\b/g, "$1,$2")
    .replace(/\s+/g, " ")
    .trim();
  return {
    id: data.id,
    subject: header(data.payload, "Subject"),
    from: header(data.payload, "From"),
    body,
    internalDateIso: new Date(ms).toISOString(),
  };
}
