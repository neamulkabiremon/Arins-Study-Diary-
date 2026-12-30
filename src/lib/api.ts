/**
 * Client for the AWS Lambda API Gateway backend (MongoDB Atlas + Bedrock).
 */

import { getToken } from "@/lib/session";
import type {
  DailyPlan,
  EncouragementNote,
  ExtractedTaskDraft,
  MoneyExpenseCategory,
  MoneyPerson,
  MoneySummary,
  MoneyTransaction,
  PointsWallet,
  RewardChoice,
  RewardClaim,
  RewardRedemption,
} from "@/lib/types";

import { resolveApiBase } from "@/lib/api-base";

function apiBase(): string {
  const base = resolveApiBase();
  if (!base) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is not configured");
  }
  return base;
}

function authHeader(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fileToBase64Payload(file: File): Promise<{
  mimeType: string;
  data: string;
}> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const mimeType = file.type || "image/jpeg";
  return { mimeType, data: btoa(binary) };
}

export type ApiUser = {
  id: string;
  role: "arin" | "emon" | "member";
  email: string;
  displayName?: string;
  avatarDataUrl?: string | null;
  features?: {
    money: boolean;
    rewards: boolean;
    diary: boolean;
    interview?: boolean;
    french?: boolean; hsc?: boolean; awsExam?: boolean;
  };
  partnerId?: string | null;
  partner?: {
    id: string;
    role: "arin" | "emon" | "member";
    displayName: string;
    avatarDataUrl?: string | null;
  } | null;
};

export async function apiLogin(email: string, password: string) {
  const res = await fetch(`${apiBase()}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Login failed");
  return data as {
    token: string;
    user: ApiUser;
  };
}

export async function apiSignup(input: {
  email: string;
  password: string;
  displayName: string;
}) {
  const res = await fetch(`${apiBase()}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not create account");
  return data as {
    token: string;
    user: ApiUser;
  };
}

export async function apiCreatePartnerInvite() {
  const res = await fetch(`${apiBase()}/partner/invite`, {
    method: "POST",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not create invite");
  return data as { code: string; link: string; expiresAt: string };
}

export async function apiGetPartnerInvite() {
  const res = await fetch(`${apiBase()}/partner/invite`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load invite");
  return data as {
    partner: ApiUser["partner"];
    invite: { expiresAt: string; createdAt: string; hasPending: boolean } | null;
  };
}

export async function apiRevokePartnerInvite() {
  const res = await fetch(`${apiBase()}/partner/invite`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not revoke invite");
  return data as { ok: boolean };
}

export async function apiAcceptPartnerInvite(code: string) {
  const res = await fetch(`${apiBase()}/partner/accept`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not accept invite");
  return data as { ok: boolean; partner: ApiUser["partner"] };
}

export async function apiUnlinkPartner() {
  const res = await fetch(`${apiBase()}/partner`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not unlink");
  return data as { ok: boolean };
}

export async function apiMe() {
  const res = await fetch(`${apiBase()}/auth/me`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load profile");
  return data as { user: ApiUser };
}

export async function apiUpdateAvatar(avatarDataUrl: string | null) {
  const res = await fetch(`${apiBase()}/auth/avatar`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ avatarDataUrl }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save photo");
  return data as { ok: boolean; user: ApiUser };
}

export async function apiExtract(file: File) {
  const { normalizeImageForAi } = await import("@/lib/normalize-image");
  const safe = await normalizeImageForAi(file);
  const payload = await fileToBase64Payload(safe);
  const res = await fetch(`${apiBase()}/extract`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Extraction failed");
  return data as {
    tasks: ExtractedTaskDraft[];
    notes?: string;
    provider: string;
    notice?: string;
  };
}

export async function apiUpload(
  file: File,
  planDate?: string,
  kind: "notebook" | "fulfillment" | "receipt" = "notebook",
  stageOnly = false,
) {
  const { normalizeImageForAi } = await import("@/lib/normalize-image");
  const safe = await normalizeImageForAi(file);
  const payload = await fileToBase64Payload(safe);
  const res = await fetch(`${apiBase()}/upload`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ ...payload, planDate, kind, stageOnly }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Upload failed");
  return data as {
    path: string;
    fileId?: string;
    planDate: string | null;
    kind?: string;
    folder: string;
    filename: string;
    signedUrl: string | null;
  };
}

export async function apiMoneySummary(person: MoneyPerson, month: string) {
  const q = new URLSearchParams({ person, month });
  const res = await fetch(`${apiBase()}/money/summary?${q.toString()}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load money summary");
  return data as MoneySummary;
}

export type GmailStatus = {
  connected: boolean;
  email: string | null;
  label: string;
  lastSyncAt: string | null;
  lastSyncAdded: number;
  lastSyncSkipped: number;
  lastAutoSyncDhakaDate?: string | null;
  autoSync?: string | null;
};

export async function apiGmailStatus() {
  const res = await fetch(`${apiBase()}/gmail/status`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load Gmail status");
  return data as GmailStatus;
}

export async function apiGmailAuthUrl() {
  const res = await fetch(`${apiBase()}/gmail/auth-url`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not start Gmail connect");
  return data as { url: string };
}

export async function apiGmailSync() {
  const res = await fetch(`${apiBase()}/gmail/sync`, {
    method: "POST",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Gmail sync failed");
  return data as {
    ok: boolean;
    email: string;
    label: string;
    scanned: number;
    added: number;
    skipped: number;
    unparsed: number;
    aiLabeled?: number;
    repaired?: number;
    quotaHit?: boolean;
    message?: string;
  };
}

export async function apiGmailDisconnect() {
  const res = await fetch(`${apiBase()}/gmail/connect`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not disconnect Gmail");
  return data as { ok: boolean };
}

export async function apiMoneyTransactions(person: MoneyPerson, month: string) {
  const q = new URLSearchParams({ person, month });
  const res = await fetch(`${apiBase()}/money/transactions?${q.toString()}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load transactions");
  return data as { person: MoneyPerson; month: string; transactions: MoneyTransaction[] };
}

export async function apiMoneyCreateTransaction(body: {
  person: MoneyPerson;
  kind: "income" | "expense";
  amountTk: number;
  category: string;
  note?: string | null;
  date: string;
  ledger?: "bank" | "credit_card" | null;
  receiptFileId?: string | null;
  balanceAfterTk?: number | null;
}) {
  const res = await fetch(`${apiBase()}/money/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not create transaction");
  return data as { transaction: MoneyTransaction };
}

export async function apiMoneyUpdateTransaction(
  id: string,
  body: Partial<{
    person: MoneyPerson;
    kind: "income" | "expense";
    amountTk: number;
    category: string;
    note?: string | null;
    date: string;
    ledger?: "bank" | "credit_card" | null;
    receiptFileId?: string | null;
  }>,
) {
  const res = await fetch(`${apiBase()}/money/transactions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update transaction");
  return data as { transaction: MoneyTransaction };
}

export async function apiMoneyDeleteTransaction(id: string) {
  const res = await fetch(`${apiBase()}/money/transactions/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete transaction");
  return data as { ok: boolean };
}

export async function apiMoneySetBudgets(body: {
  person: MoneyPerson;
  month: string;
  budgets: Array<{ category: MoneyExpenseCategory; limitTk: number }>;
}) {
  const res = await fetch(`${apiBase()}/money/budgets`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save budgets");
  return data as {
    person: MoneyPerson;
    month: string;
    budgets: Array<{ id: string; category: MoneyExpenseCategory; limitTk: number }>;
  };
}

export async function apiMoneySetMonthLimit(body: {
  person: MoneyPerson;
  month: string;
  limitTk: number;
}) {
  const res = await fetch(`${apiBase()}/money/month-limit`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save month limit");
  return data as {
    person: MoneyPerson;
    month: string;
    limitTk: number;
    cleared: boolean;
  };
}

export async function apiMoneyReceiptDraft(person: MoneyPerson, file: File) {
  return apiMoneyExtract({ person, file });
}

export async function apiMoneyExtract(opts: {
  person: MoneyPerson;
  file?: File | null;
  text?: string | null;
}) {
  const body: Record<string, unknown> = { person: opts.person };
  if (opts.text?.trim()) body.text = opts.text.trim();
  if (opts.file) {
    const { normalizeImageForAi } = await import("@/lib/normalize-image");
    const safe = await normalizeImageForAi(opts.file);
    const payload = await fileToBase64Payload(safe);
    body.mimeType = payload.mimeType;
    body.data = payload.data;
  }
  const res = await fetch(`${apiBase()}/money/extract`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not extract money details");
  return data as {
    draft: {
      person: MoneyPerson;
      amountTk: number;
      merchant: string;
      kind: "income" | "expense";
      category: string;
      ledger?: "bank" | "credit_card";
      date: string | null;
      note: string;
      balanceAfterTk?: number | null;
      sourceType?: string;
      confidence: number;
    };
  };
}

export async function apiSetFeatureFlags(
  userId: string,
  features: { money: boolean; rewards: boolean; diary: boolean; interview?:boolean; french?: boolean; hsc?: boolean; awsExam?:boolean },
) {
  const res = await fetch(`${apiBase()}/admin/features`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ userId, features }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update features");
  return data as {
    ok: boolean;
    userId: string;
    role: "arin" | "emon";
    features: { money: boolean; rewards: boolean; diary: boolean; interview?:boolean; french?: boolean; hsc?: boolean; awsExam?:boolean };
  };
}

export async function apiMoneyAdvice(person: MoneyPerson, month: string) {
  const res = await fetch(`${apiBase()}/money/advice`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ person, month }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load advice");
  return data as { summary: string; actions: string[] };
}

export async function apiConfirmPlan(body: {
  draftOnly?: boolean;
  expectedRevision?: string | null;
  planDate?: string;
  photoPath?: string | null;
  tasks: Array<{
    title: string;
    tags: Array<
      | "HSC"
      | "Medical"
      | "Engineering"
      | "Work"
      | "Gym"
      | "Language"
      | "Reading"
      | "Personal"
    >;
    isFrog: boolean;
    firstFiveMinutes?: string | null;
    uncertain?: boolean;
  }>;
}) {
  const res = await fetch(`${apiBase()}/plans/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not confirm plan");
  return data as { planId: string; planDate: string; updatedAt: string };
}

export async function apiGetTodayPlan() {
  const res = await fetch(`${apiBase()}/plans/today`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load today");
  return data as {
    plan: DailyPlan | null;
    planDate: string;
    streak?: number;
    mood?: import("@/lib/types").MoodKind | null;
    focusStatus?: import("@/lib/types").FocusStatus | null;
  };
}

export async function apiGetTomorrowPlan() {
  const res = await fetch(`${apiBase()}/plans/tomorrow`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load tomorrow");
  return data as {
    plan: DailyPlan | null;
    planDate: string;
  };
}

export async function apiGetPhoto(fileId: string) {
  const res = await fetch(`${apiBase()}/photos/${encodeURIComponent(fileId)}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load photo");
  const mimeType = String(data.mimeType || "image/jpeg");
  const url =
    typeof data.url === "string" && data.url.length > 0 ? data.url : null;
  const dataUrl =
    typeof data.dataUrl === "string" && data.dataUrl.length > 0
      ? data.dataUrl
      : null;
  // Prefer CDN/S3 signed URL; keep dataUrl for GridFS fallback.
  const displayUrl = url || dataUrl;
  if (!displayUrl) {
    throw new Error("Photo response missing url/dataUrl");
  }
  return {
    mimeType,
    url,
    dataUrl,
    expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
    via: typeof data.via === "string" ? data.via : null,
    /** Ready for <img src> — signed CDN URL or legacy data URL */
    displayUrl,
  };
}

export async function apiToggleTask(taskId: string, completed: boolean) {
  const res = await fetch(`${apiBase()}/tasks/${taskId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ completed }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update task");
  return data as {
    ok: boolean;
    planDate: string;
    taskId?: string;
    taskTitle?: string | null;
    isFrog?: boolean;
    scoreDelta?: number;
    score?: {
      total: number;
      studyStar: boolean;
      fullPlan: boolean;
      completedCount?: number;
      totalCount?: number;
    };
    wallet?: PointsWallet;
  };
}

export async function apiClaimReward(
  choice: RewardChoice,
  amount?: number,
  extras?: {
    note?: string;
    paymentMethod?: "bkash" | "rocket" | "nagad" | "other";
    paymentNumber?: string;
    datePlan?: import("@/lib/types").DatePlanExtras;
  },
) {
  const res = await fetch(`${apiBase()}/rewards/claim`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({
      choice,
      amount,
      note: extras?.note,
      paymentMethod: extras?.paymentMethod,
      paymentNumber: extras?.paymentNumber,
      datePlan: extras?.datePlan,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not claim reward");
  return data as {
    claim: RewardClaim & {
      pointsSpent?: number;
      tkAmount?: number | null;
    };
    wallet?: PointsWallet;
  };
}

export async function apiFulfillReward(claimId: string, photoFileId?: string) {
  const res = await fetch(`${apiBase()}/rewards/fulfill`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ claimId, photoFileId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not fulfill reward");
  return data;
}

export async function apiPresence() {
  try {
    const res = await fetch(`${apiBase()}/presence`, {
      method: "POST",
      headers: { ...authHeader() },
    });
    if (!res.ok) return;
  } catch {
    /* offline / cold API — heartbeat must never crash the UI */
  }
}

export async function apiSetMood(mood: import("@/lib/types").MoodKind) {
  const res = await fetch(`${apiBase()}/mood`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ mood }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save mood");
  return data as { ok: boolean; mood: string; date: string };
}

export async function apiFocus(body: {
  action: "start" | "clear";
  taskId?: string;
  taskTitle?: string | null;
  minutes?: 2 | 15 | 25 | 50;
  note?: string | null;
}) {
  const res = await fetch(`${apiBase()}/focus`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update focus");
  return data as {
    ok: boolean;
    focusStatus: import("@/lib/types").FocusStatus | null;
  };
}

export async function apiGetEveningClose(date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : "";
  const res = await fetch(`${apiBase()}/evening-close${q}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load evening close");
  return data as {
    closeDate: string;
    close: {
      finished: string;
      slipped: string;
      lineToPartner: string;
      seededTomorrow: boolean;
      noteSent: boolean;
      updatedAt: string;
    } | null;
  };
}

export async function apiPostEveningClose(body: {
  finished?: string;
  slipped?: string;
  lineToPartner?: string;
  seedTomorrow?: boolean;
  sendToPartner?: boolean;
}) {
  const res = await fetch(`${apiBase()}/evening-close`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save evening close");
  return data as {
    ok: boolean;
    closeDate: string;
    seededTomorrow: boolean;
    noteSent: boolean;
  };
}

export async function apiWeekDigest() {
  const res = await fetch(`${apiBase()}/together/week-digest`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load week digest");
  return data as {
    today: string;
    weekStart: string;
    people: Array<{
      role: "arin" | "emon";
      displayName: string;
      streak: number;
      weekStars: number;
      weekDone: number;
      weekTotal: number;
      topTasks: string[];
      monthProgressPct: number;
      dateEligible: boolean;
      walletBalance: number;
    }>;
    photos: Array<{
      planDate: string;
      photoFileId: string;
      photoS3Key: string | null;
      ownerId: string;
    }>;
    safeToSpendTk: number | null;
    extraDateCost: number;
  };
}

export async function apiTogetherTimeline(month?: string) {
  const q = month ? `?month=${encodeURIComponent(month)}` : "";
  const res = await fetch(`${apiBase()}/together/timeline${q}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load timeline");
  return data as {
    month: string;
    items: Array<{
      at: string;
      kind: "photo" | "note" | "date" | "star" | "close";
      title: string;
      body?: string | null;
      photoFileId?: string | null;
    }>;
  };
}

export async function apiListFrogMemories() {
  const res = await fetch(`${apiBase()}/frog/memories`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load memories");
  return data as {
    memories: Array<{
      id: string;
      kind: string;
      text: string;
      pinned: boolean;
      updatedAt: string;
    }>;
  };
}

export async function apiCreateFrogMemory(body: {
  kind?: string;
  text: string;
  pinned?: boolean;
}) {
  const res = await fetch(`${apiBase()}/frog/memories`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save memory");
  return data as { ok: boolean; memory: { id: string; text: string; kind: string } };
}

export async function apiDeleteFrogMemory(id: string) {
  const res = await fetch(`${apiBase()}/frog/memories/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete memory");
  return data as { ok: boolean };
}

export async function apiGetNudgePrefs() {
  const res = await fetch(`${apiBase()}/nudge-prefs`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load nudge prefs");
  return data as {
    prefs: {
    pauseTaskUntil?:string; quietStart?:string; quietEnd?:string;
    penalties?: boolean; taskEmail?:boolean; shareTasks?:boolean; shareNotebook?:boolean;
      planConfirmEmail: boolean;
      partnerNudgeOptIn: boolean;
      dayPartEmail: boolean;
    };
  };
}

export async function apiHumanize(body: {
  text: string;
  tone?: "natural" | "casual" | "professional" | "warm" | "concise";
}) {
  const res = await fetch(`${apiBase()}/tools/humanize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not humanize text");
  return data as { ok: boolean; humanized: string; notes: string };
}

export async function apiSetNudgePrefs(prefs: {
    pauseTaskUntil?:string; quietStart?:string; quietEnd?:string;
    penalties?: boolean; taskEmail?:boolean; shareTasks?:boolean; shareNotebook?:boolean;

  planConfirmEmail?: boolean;
  partnerNudgeOptIn?: boolean;
  dayPartEmail?: boolean;
}) {
  const res = await fetch(`${apiBase()}/nudge-prefs`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(prefs),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save nudge prefs");
  return data as {
    ok: boolean;
    prefs: {
    pauseTaskUntil?:string; quietStart?:string; quietEnd?:string;
    penalties?: boolean; taskEmail?:boolean; shareTasks?:boolean; shareNotebook?:boolean;
      planConfirmEmail: boolean;
      partnerNudgeOptIn: boolean;
      dayPartEmail: boolean;
    };
  };
}

export async function apiListWishlist() {
  const res = await fetch(`${apiBase()}/wishlist`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load wishlist");
  return data as { items: import("@/lib/types").WishlistItem[] };
}

export async function apiCreateWishlistItem(body: {
  choice: import("@/lib/types").WishlistItem["choice"];
  label: string;
  url?: string | null;
}) {
  const res = await fetch(`${apiBase()}/wishlist`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not add wishlist item");
  return data as { item: import("@/lib/types").WishlistItem };
}

export async function apiDeleteWishlistItem(id: string) {
  const res = await fetch(`${apiBase()}/wishlist/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete item");
  return data;
}

export async function apiPhotoGallery(month?: string, who?: "partner") {
  const q = new URLSearchParams();
  if (month) q.set("month", month);
  if (who) q.set("who", who);
  const res = await fetch(
    `${apiBase()}/photos/gallery${q.toString() ? `?${q}` : ""}`,
    { headers: { ...authHeader() } },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load gallery");
  return data as {
    month: string;
    items: Array<{
      planDate: string;
      photoFileId: string;
      taskCount: number;
    }>;
  };
}

export async function apiCancelReward(claimId: string) {
  const res = await fetch(`${apiBase()}/rewards/cancel`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ claimId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not cancel reward");
  return data as {
    claim: { id: string; choice: RewardChoice; cancelled: boolean };
    wallet?: PointsWallet;
    ownerWallet?: PointsWallet;
  };
}

export async function apiCreateNote(body: string) {
  const res = await fetch(`${apiBase()}/encouragement`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ body }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save note");
  return data as {
    note: EncouragementNote;
  };
}

const pendingNotes=new Map<string,Promise<{notes:EncouragementNote[]}>>();
export function apiListNotes(){
const key=getToken()??"";
const pending=pendingNotes.get(key);if(pending)return pending;
const request=fetchNotes().finally(()=>pendingNotes.delete(key));pendingNotes.set(key,request);return request;
}
async function fetchNotes() {
  const res = await fetch(`${apiBase()}/encouragement`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load notes");
  return data as {
    notes: EncouragementNote[];
  };
}

export async function apiGetWeekProgress() {
  const res = await fetch(`${apiBase()}/rewards/week`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load rewards");
  return data as {
    weekStart: string;
    starDays: string[];
    starCount: number;
    unlocked: boolean;
    unlockedSoft: boolean;
    unlockedMid: boolean;
    unlockedHigh: boolean;
    claimed: boolean;
    claimedChoice: RewardChoice | null;
    fulfilled: boolean;
    fullPlanDaysThisMonth: number;
    dateClaimedThisMonth: boolean;
    dateEligible: boolean;
    dateMinFullPlans: number;
    wallet: PointsWallet;
    monthEarned: number;
    extraDateCost: number;
    monthProgressPct: number;
    streak?: number;
    recentClaims: RewardRedemption[];
    claim: RewardClaim | null;
  };
}

export type FrogPermission = {state:"private"|"pending"|"shared"; id:string|null};
export type FrogAction = "request"|"approve"|"decline"|"stop"|"cancel";
export async function apiChangeFrogAccess(action:FrogAction,partner:string,id:string|null){
  const res = await fetch(`${apiBase()}/partner/frog-access`,{
    method:"POST",headers:{"Content-Type":"application/json",...authHeader()},
    body:JSON.stringify({action,partner,id}),
  });
  if(!res.ok)throw Error((await res.json()).error||"Could not update sharing");
}

export async function apiGetPartnerToday() {
  const res = await fetch(`${apiBase()}/partner/today`, {
    cache:"no-store",headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load partner");
  return data as {
    access?:{mine:FrogPermission;theirs:FrogPermission};
    planDate: string;
    partner: {
      id: string;
      role: "arin" | "emon" | "member";
      displayName: string;
      email: string;
      avatarDataUrl?: string | null;
      lastActive?: string | null;
      mood?: import("@/lib/types").MoodKind | null;
      streak?: number;
      focusStatus?: import("@/lib/types").FocusStatus | null;
    };
    plan: DailyPlan | null;
    pulse?: {
      frogDone: boolean;
      frogTitle: string | null;
      lastCompletedAt: string | null;
      lastCompletedTitle: string | null;
    };
    wallet: PointsWallet;
    dateClaimedThisMonth: boolean;
    extraDateCost: number;
  };
}

export type LeaderboardPerson = {
  id: string;
  role: "arin" | "emon" | "member";
  displayName: string;
  email: string;
  avatarDataUrl: string | null;
  streak: number;
  weekStars: number;
  monthEarned: number;
  walletBalance: number;
  today: {
    hasPlan: boolean;
    done: number;
    total: number;
    pct: number;
    score: number;
    studyStar: boolean;
    frogDone: boolean;
    frogTitle: string | null;
  };
};

/** Duo board for Us/Together — both can read. */
export async function apiGetLeaderboard() {
  const res = await fetch(`${apiBase()}/together/leaderboard`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load leaderboard");
  return data as {
    planDate: string;
    weekStart: string;
    viewerRole: "arin" | "emon" | "member";
    people: LeaderboardPerson[];
  };
}

export type EmonDashboardClaim = {
  id: string;
  ownerId: string;
  weekStart: string;
  choice: RewardChoice;
  pointsSpent: number | null;
  tkAmount: number | null;
  note: string | null;
  paymentMethod: string | null;
  paymentNumber: string | null;
  datePlan: {
    activity: string;
    whenText: string;
    place?: string | null;
  } | null;
  fulfillPhotoId: string | null;
  claimedAt: string;
  fulfilled: boolean;
  fulfilledAt: string | null;
  isDate: boolean;
};

export type EmonDashboardPerson = {
  id: string;
  role: "arin" | "emon";
  displayName: string;
  email: string;
  avatarDataUrl: string | null;
  lastActive: string | null;
  mood: import("@/lib/types").MoodKind | null;
  streak: number;
  weekStars: number;
  monthEarned: number;
  wallet: PointsWallet;
  features?: {
    money: boolean;
    rewards: boolean;
    diary: boolean;
    interview?: boolean;
    french?: boolean; hsc?: boolean; awsExam?: boolean;
  };
  today: {
    hasPlan: boolean;
    done: number;
    total: number;
    score: number;
    studyStar: boolean;
  };
};

/** Emon-only admin dashboard: both progress + all withdrawals/claims. */
export async function apiGetEmonDashboard() {
  const res = await fetch(`${apiBase()}/emon/dashboard`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load admin dashboard");
  return data as {
    planDate: string;
    people: EmonDashboardPerson[];
    openClaims: EmonDashboardClaim[];
    recentClaims: EmonDashboardClaim[];
    notes: EncouragementNote[];
    claims: EmonDashboardClaim[];
  };
}

export async function apiAddTask(body: {
  title: string;
  planDate?: "today" | "tomorrow" | string;
  tags?: string[];
  isFrog?: boolean;
  firstFiveMinutes?: string | null;
  startTime?: string | null;
}) {
  const res = await fetch(`${apiBase()}/tasks/add`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not add task");
  return data as { ok: boolean; plan: DailyPlan | null; task: StudyTaskLike };
}

type StudyTaskLike = {
  id: string;
  title: string;
  tags: string[];
  isFrog: boolean;
  firstFiveMinutes?: string | null;
  completed: boolean;
  sortOrder: number;
};

export async function apiBrainDump(text: string) {
  const res = await fetch(`${apiBase()}/extract/text`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not sort brain dump");
  return data as {
    tasks: ExtractedTaskDraft[];
    notes?: string;
    provider: string;
  };
}

export async function apiListRoutines() {
  const res = await fetch(`${apiBase()}/routines`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load routines");
  return data as {
    routines: Array<{
      id: string;
      name: string;
      tasks: Array<{
        title: string;
        tags: string[];
        firstFiveMinutes?: string | null;
        isFrog?: boolean;
      }>;
      updatedAt: string;
    }>;
  };
}

export async function apiUpsertRoutine(body: {
  id?: string;
  name: string;
  tasks: Array<{
    title: string;
    tags: string[];
    firstFiveMinutes?: string | null;
    isFrog?: boolean;
  }>;
}) {
  const res = await fetch(`${apiBase()}/routines`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save routine");
  return data;
}

export async function apiApplyRoutine(body: {
  routineId: string;
  planDate?: string;
  merge?: boolean;
}) {
  const res = await fetch(`${apiBase()}/routines/apply`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not apply routine");
  return data as { ok: boolean; drafts: ExtractedTaskDraft[] };
}

export async function apiDeleteRoutine(id: string) {
  const res = await fetch(`${apiBase()}/routines/${id}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete routine");
  return data;
}

export async function apiWeeklyReview(weekStart?: string) {
  const q = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : "";
  const res = await fetch(`${apiBase()}/review/week${q}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load weekly review");
  return data as {
    weekStart: string;
    days: Array<{
      date: string;
      taskCount: number;
      doneCount: number;
      frogTitle: string | null;
      frogDone: boolean;
      studyStar: boolean;
      unfinished: string[];
    }>;
    totals: {
      completed: number;
      total: number;
      frogDone: number;
      frogTotal: number;
    };
    topAvoided: Array<{ title: string; count: number }>;
    pattern: string;
    wins: string[];
  };
}

export async function apiStreakRepair() {
  const res = await fetch(`${apiBase()}/streak/repair`, {
    method: "POST",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not start comeback");
  return data as { ok: boolean; message: string; comebackDate: string };
}

export async function apiListHabits() {
  const res = await fetch(`${apiBase()}/habits`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load habits");
  return data as {
    habits: Array<{
      id: string;
      title: string;
      checks: Record<string, boolean>;
      checkedToday?: boolean;
    }>;
    today: string;
  };
}

export async function apiUpsertHabit(body: { id?: string; title: string }) {
  const res = await fetch(`${apiBase()}/habits`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save habit");
  return data;
}

export async function apiCheckHabit(habitId: string, checked: boolean) {
  const res = await fetch(`${apiBase()}/habits/check`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({ habitId, checked }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update habit");
  return data;
}

export async function apiDeleteHabit(id: string) {
  const res = await fetch(`${apiBase()}/habits/${id}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete habit");
  return data;
}

export async function apiListGoals() {
  const res = await fetch(`${apiBase()}/goals`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load goals");
  return data as {
    goals: Array<{
      id: string;
      title: string;
      targetNote?: string | null;
      done: boolean;
      createdAt: string;
    }>;
  };
}

export async function apiUpsertGoal(body: {
  id?: string;
  title: string;
  targetNote?: string | null;
  done?: boolean;
}) {
  const res = await fetch(`${apiBase()}/goals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save goal");
  return data;
}

export async function apiDeleteGoal(id: string) {
  const res = await fetch(`${apiBase()}/goals/${id}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete goal");
  return data;
}

export async function apiExport(kind: "tasks" | "money", month?: string, person?: string) {
  const q = new URLSearchParams({ kind });
  if (month) q.set("month", month);
  if (person) q.set("person", person);
  const res = await fetch(`${apiBase()}/export?${q.toString()}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not export");
  return data as { csv: string; filename: string; kind: string };
}

export function hasApiBaseUrl(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_API_BASE_URL);
}

export type DatePlanDto = {
  id: string;
  dateKey: string;
  answers: import("@/lib/date-plan").DatePlanAnswers;
  authorId: string;
  authorRole: "arin" | "emon" | "member";
  authorName: string;
  quizStep?: string | null;
  completed?: boolean;
  createdAt: string;
  updatedAt: string;
};

export async function apiGetDatePlan(dateKey = "2026-12-04") {
  const res = await fetch(
    `${apiBase()}/date-plans?dateKey=${encodeURIComponent(dateKey)}`,
    { headers: { ...authHeader() } },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load date plan");
  return data as {
    dateKey: string;
    plans: DatePlanDto[];
    plan: DatePlanDto | null;
  };
}

export async function apiListDatePlanHistory() {
  const res = await fetch(`${apiBase()}/date-plans/history`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load date history");
  return data as {
    history: { dateKey: string; updatedAt: string; authors: string[] }[];
  };
}

export async function apiSaveDatePlan(body: {
  dateKey?: string;
  answers: import("@/lib/date-plan").DatePlanAnswers;
  quizStep?: string | null;
  completed?: boolean;
}) {
  const res = await fetch(`${apiBase()}/date-plans`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({
      dateKey: body.dateKey ?? "2026-12-04",
      answers: body.answers,
      quizStep: body.quizStep ?? null,
      completed: Boolean(body.completed),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save date plan");
  return data as { plan: DatePlanDto; plans: DatePlanDto[] };
}

export type FrogMessageDto = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type FrogConversationDto = {
  id: string;
  title: string;
  projectId?: string | null;
  pinned?: boolean;
  archived?: boolean;
  locked?: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  preview: string;
  messages?: FrogMessageDto[];
};

export type FrogProjectDto = {
  id: string;
  name: string;
  instructions: string;
  pinned: boolean;
  icon: string;
  createdAt: string;
  updatedAt: string;
};

export async function apiListFrogProjects() {
  const res = await fetch(`${apiBase()}/frog/projects`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load projects");
  return data as { projects: FrogProjectDto[] };
}

export async function apiCreateFrogProject(input: {
  name: string;
  instructions?: string;
  icon?: string;
  pinned?: boolean;
}) {
  const res = await fetch(`${apiBase()}/frog/projects`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not create project");
  return data as { project: FrogProjectDto };
}

export async function apiUpdateFrogProject(
  id: string,
  input: {
    name?: string;
    instructions?: string | null;
    icon?: string | null;
    pinned?: boolean;
  },
) {
  const res = await fetch(`${apiBase()}/frog/projects/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update project");
  return data as { project: FrogProjectDto };
}

export async function apiDeleteFrogProject(id: string) {
  const res = await fetch(`${apiBase()}/frog/projects/${id}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete project");
  return data as { ok: boolean; id: string };
}

export async function apiListFrogConversations(opts?: {
  projectId?: string | null;
  archived?: boolean;
}) {
  const q = new URLSearchParams();
  if (opts?.projectId) q.set("projectId", opts.projectId);
  if (opts?.archived) q.set("archived", "1");
  const qs = q.toString();
  const res = await fetch(
    `${apiBase()}/frog/conversations${qs ? `?${qs}` : ""}`,
    {
      headers: { ...authHeader() },
    },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load chats");
  return data as { conversations: FrogConversationDto[] };
}

export async function apiCreateFrogConversation(opts?: {
  title?: string;
  projectId?: string | null;
}) {
  const res = await fetch(`${apiBase()}/frog/conversations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify({
      ...(opts?.title ? { title: opts.title } : {}),
      ...(opts?.projectId ? { projectId: opts.projectId } : {}),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not start chat");
  return data as { conversation: FrogConversationDto };
}

export async function apiGetFrogConversation(id: string) {
  const res = await fetch(`${apiBase()}/frog/conversations/${id}`, {
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not open chat");
  return data as { conversation: FrogConversationDto };
}

export async function apiRenameFrogConversation(id: string, title: string) {
  return apiUpdateFrogConversation(id, { title });
}

export async function apiUpdateFrogConversation(
  id: string,
  input: {
    title?: string;
    pinned?: boolean;
    archived?: boolean;
    locked?: boolean;
    projectId?: string | null;
  },
) {
  const res = await fetch(`${apiBase()}/frog/conversations/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not update chat");
  return data as { conversation: FrogConversationDto };
}

export async function apiDeleteFrogConversation(id: string) {
  const res = await fetch(`${apiBase()}/frog/conversations/${id}`, {
    method: "DELETE",
    headers: { ...authHeader() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not delete chat");
  return data as { ok: boolean; id: string };
}

export type FrogChatAttachment = {
  kind: "image" | "text";
  name: string;
  mimeType?: string;
  data: string;
};

export type FrogChatMode = "general" | "study" | "french" | "code";

export type FrogModelTier = "auto" | "light" | "balanced" | "strong" | "max";

export type FrogModelUsed = {
  requested: FrogModelTier;
  tier: Exclude<FrogModelTier, "auto">;
  family: string;
  label: string;
  costLabel: string;
  modelId: string;
};

export type FrogModelTierInfo = {
  id: FrogModelTier;
  family: string;
  label: string;
  blurb: string;
  costLabel: string;
  approxInPerMTok: number | null;
  approxOutPerMTok: number | null;
};

/** Client-side catalog (mirrors backend) for instant picker UI. */
export const FROG_MODEL_TIERS: FrogModelTierInfo[] = [
  {
    id: "auto",
    family: "Frog",
    label: "Auto",
    blurb: "Picks Light → Max from your message",
    costLabel: "varies",
    approxInPerMTok: null,
    approxOutPerMTok: null,
  },
  {
    id: "light",
    family: "Claude Haiku",
    label: "Light",
    blurb: "Fast & cheap — short answers, simple drills",
    costLabel: "$",
    approxInPerMTok: 0.8,
    approxOutPerMTok: 4,
  },
  {
    id: "balanced",
    family: "Claude Sonnet",
    label: "Balanced",
    blurb: "Everyday chat — study, French, most coding",
    costLabel: "$$",
    approxInPerMTok: 3,
    approxOutPerMTok: 15,
  },
  {
    id: "strong",
    family: "Claude Sonnet",
    label: "Strong",
    blurb: "Harder reasoning — multi-step, tougher code",
    costLabel: "$$$",
    approxInPerMTok: 3,
    approxOutPerMTok: 15,
  },
  {
    id: "max",
    family: "Claude Opus",
    label: "Max",
    blurb: "Top brain — deep debug, hard exams",
    costLabel: "$$$$",
    approxInPerMTok: 15,
    approxOutPerMTok: 75,
  },
];

export type FrogAppliedAction = {
  proposal?:Omit<ExtractedTaskDraft,"clientId"|"uncertain">&{date:string};
  type: string;
  ok: boolean;
  detail: string;
};

export type FrogChatRequest = {
  interviewPractice?:boolean;
  conversationId?: string | null;
  projectId?: string | null;
  message: string;
  attachments?: FrogChatAttachment[];
  temporary?: boolean;
  regenerate?: boolean;
  editMessageId?: string | null;
  mode?: FrogChatMode;
  modelTier?: FrogModelTier;
  useDiaryContext?: boolean;
  diaryContext?: string | null;
};

export type FrogChatHandlers = {
  signal?: AbortSignal;
  onMeta?: (meta: {
    conversationId: string;
    title: string;
    projectId?: string | null;
    userMessage: FrogMessageDto;
    temporary?: boolean;
    model?: FrogModelUsed;
  }) => void;
  onToken?: (text: string) => void;
  /** Fired when the server starts Bedrock image generation (SSE). */
  onImageGenerating?: () => void;
  onDone?: (done: {
    conversationId: string;
    title: string;
    projectId?: string | null;
    message: FrogMessageDto;
    userMessage?: FrogMessageDto;
    temporary?: boolean;
    actions?: FrogAppliedAction[];
    model?: FrogModelUsed;
  }) => void;
};

/** Magic wand: rewrite selected prompt + short teaching tip. */
export async function apiFrogImprovePrompt(body: {
  text: string;
  fullDraft?: string;
  mode?: FrogChatMode;
}): Promise<{ improved: string; tip: string }> {
  const res = await fetch(`${apiBase()}/frog/improve-prompt`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error ?? "Could not improve prompt",
    );
  }
  return data as { improved: string; tip: string };
}

/** Prefer SSE locally; fall back to buffered JSON (Lambda). */
export async function apiFrogChat(
  body: FrogChatRequest,
  handlers: FrogChatHandlers = {},
) {
  const res = await fetch(`${apiBase()}/frog/chat?stream=1`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
      ...authHeader(),
    },
    body: JSON.stringify(body),
    signal: handlers.signal,
  });

  const contentType = res.headers.get("content-type") || "";
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      (data as { error?: string }).error ?? "Frog AI could not reply",
    );
  }

  if (res.status === 202 || contentType.includes("application/json")) {
    const pending = (await res.clone().json().catch(() => null)) as {
      pending?: boolean;
      jobId?: string;
      conversationId?: string;
      title?: string;
      projectId?: string | null;
      userMessage?: FrogMessageDto;
      temporary?: boolean;
      model?: FrogModelUsed;
    } | null;
    if (pending?.pending && pending.jobId) {
      handlers.onMeta?.({
        conversationId: pending.conversationId || "",
        title: pending.title || "New chat",
        projectId: pending.projectId,
        userMessage: pending.userMessage!,
        temporary: pending.temporary,
        model: pending.model,
      });
      const started = Date.now();
      while (Date.now() - started < 85_000) {
        if (handlers.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        await new Promise((r) => setTimeout(r, 800));
        const poll = await fetch(
          `${apiBase()}/frog/jobs/${encodeURIComponent(pending.jobId)}`,
          { headers: { ...authHeader() }, signal: handlers.signal },
        );
        const job = (await poll.json().catch(() => ({}))) as {
          status?: string;
          error?: string | null;
          result?: {
            conversationId: string;
            title: string;
            projectId?: string | null;
            message: FrogMessageDto;
            userMessage?: FrogMessageDto;
            temporary?: boolean;
            actions?: FrogAppliedAction[];
            model?: FrogModelUsed;
          } | null;
        };
        if (!poll.ok) {
          throw new Error(job.error ?? "Frog AI could not reply");
        }
        if (job.status === "error") {
          throw new Error(job.error || "Frog AI failed");
        }
        if (job.status === "done" && job.result?.message) {
          handlers.onToken?.(job.result.message.content);
          handlers.onDone?.({
            conversationId: job.result.conversationId,
            title: job.result.title,
            projectId: job.result.projectId,
            message: job.result.message,
            userMessage: job.result.userMessage,
            temporary: job.result.temporary,
            actions: job.result.actions,
            model: job.result.model,
          });
          return;
        }
      }
      throw new Error("Frog AI is taking longer than usual. Open the chat again in a moment.");
    }
  }

  if (contentType.includes("text/event-stream") && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let currentEvent = "message";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      for (const line of parts) {
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim();
          continue;
        }
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        let payload: unknown;
        try {
          payload = JSON.parse(raw);
        } catch {
          continue;
        }
        if (currentEvent === "meta") {
          handlers.onMeta?.(
            payload as {
              conversationId: string;
              title: string;
              userMessage: FrogMessageDto;
              temporary?: boolean;
              model?: FrogModelUsed;
            },
          );
        } else if (currentEvent === "token") {
          const text = (payload as { text?: string }).text;
          if (text) handlers.onToken?.(text);
        } else if (currentEvent === "image") {
          const status = (payload as { status?: string }).status;
          if (status === "generating") handlers.onImageGenerating?.();
        } else if (currentEvent === "done") {
          handlers.onDone?.(
            payload as {
              conversationId: string;
              title: string;
              message: FrogMessageDto;
              temporary?: boolean;
              actions?: FrogAppliedAction[];
              model?: FrogModelUsed;
            },
          );
        } else if (currentEvent === "error") {
          throw new Error(
            (payload as { error?: string }).error ?? "Frog AI stream error",
          );
        }
      }
    }
    return;
  }

  const data = (await res.json()) as {
    conversationId: string;
    title: string;
    message: FrogMessageDto;
    userMessage: FrogMessageDto;
    temporary?: boolean;
    actions?: FrogAppliedAction[];
    model?: FrogModelUsed;
  };
  handlers.onMeta?.({
    conversationId: data.conversationId,
    title: data.title,
    userMessage: data.userMessage,
    temporary: data.temporary,
    model: data.model,
  });
  handlers.onToken?.(data.message.content);
  handlers.onDone?.({
    conversationId: data.conversationId,
    title: data.title,
    message: data.message,
    userMessage: data.userMessage,
    temporary: data.temporary,
    actions: data.actions,
    model: data.model,
  });
}

export async function getPlanSuggestion() {
  const res = await fetch(`${apiBase()}/plans/draft`, {headers:authHeader(),cache:"no-store"});
  if (!res.ok) throw new Error("Couldn’t load suggestions. Try again.");
  return res.json() as Promise<{date:string; exam:boolean; tasks:import("./types").ExtractedTaskDraft[]}>;
}

export async function changeStudyTask(id:string, patch:{title:string}|{remove:true;successor?:string}|{restore:true}|{isFrog:true}) {
  const res = await fetch(`${apiBase()}/tasks/${encodeURIComponent(id)}/meta`, {
    method:"PATCH",headers:{"Content-Type":"application/json",...authHeader()},body:JSON.stringify(patch),
  });
  if (!res.ok) throw new Error((await res.json()).error || "Couldn’t update task.");
}

export async function accountMail(body:{action:"request"|"verify"|"finish"|"status";email?:string;code?:string;password?:string}){
 const res=await fetch(apiBase()+"/auth/account-mail",{method:"POST",headers:{"Content-Type":"application/json",...authHeader()},body:JSON.stringify(body)});
 const data=await res.json();
 if(!res.ok)throw new Error(data.error||"Please try again.");
 return data as {verified?:boolean};
}
