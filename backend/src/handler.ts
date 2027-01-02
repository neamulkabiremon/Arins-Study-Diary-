import {studioMeter} from "./routes/studio-meter.js";
import {narrate} from "./routes/narrate.js";
import {voice} from "./routes/voice.js";
import {practiceTracks} from "./routes/practice-tracks.js";
import {changeFrogAccess} from "./routes/frog-access.js";
import {hscQuiz} from "./routes/hsc-quiz.js";
import {studySync} from "./routes/study-sync.js";
import {accountData} from "./routes/account-data.js";
import {googleSignin} from "./routes/google-signin.js";
import {accountMail} from "./routes/recovery.js";
import { handleDraft } from "./routes/draft.js";
import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyHandlerV2,
} from "aws-lambda";
import { ZodError } from "zod";
import { getMethod, getPath, json, noContent } from "./http.js";
import { log } from "./log.js";
import {
  handleLogin,
  handleMe,
  handleSignup,
  handleUpdateAvatar,
} from "./routes/auth.js";
import {
  handleAcceptPartnerInvite,
  handleCreatePartnerInvite,
  handleGetPartnerInvite,
  handleRevokePartnerInvite,
  handleUnlinkPartner,
} from "./routes/partner.js";
import { handleCreateNote, handleListNotes } from "./routes/encouragement.js";
import { handleExtract } from "./routes/extract.js";
import {
  handleConfirmPlan,
  handleGetToday,
  handleGetTomorrow,
} from "./routes/plans.js";
import {
  handleGetEmonDashboard,
  handleGetLeaderboard,
  handleGetPartnerToday,
  handleGetWeekProgress,
} from "./routes/progress.js";
import {
  handleCancelReward,
  handleClaimReward,
  handleFulfillReward,
} from "./routes/rewards.js";
import { handleFocus } from "./routes/focus.js";
import {
  handleGetEveningClose,
  handlePostEveningClose,
} from "./routes/evening-close.js";
import {
  handleCreateFrogMemory,
  handleDeleteFrogMemory,
  handleListFrogMemories,
} from "./routes/frog-memory.js";
import {
  handleGetNudgePrefs,
  handleSetNudgePrefs,
} from "./routes/nudge-prefs.js";
import {
  handleTogetherTimeline,
  handleWeekDigest,
} from "./routes/together-digest.js";
import { handleSetMood } from "./routes/mood.js";
import { handleGetPhoto, handlePhotoGallery } from "./routes/photos.js";
import { handlePresence } from "./routes/presence.js";
import { handleToggleTask } from "./routes/tasks.js";
import { handleUpload } from "./routes/upload.js";
import { handleSetFeatureFlags } from "./routes/admin.js";
import {
  handleMoneyAdvice,
  handleMoneyBudgetsSet,
  handleMoneyCreate,
  handleMoneyDelete,
  handleMoneyExtract,
  handleMoneyList,
  handleMoneyMonthLimitSet,
  handleMoneyReceipt,
  handleMoneySummary,
  handleMoneyUpdate,
} from "./routes/money.js";
import {
  handleCreateWishlistItem,
  handleDeleteWishlistItem,
  handleListWishlist,
} from "./routes/wishlist.js";
import {
  handleAddTask,
  handleApplyRoutine,
  handleBrainDump,
  handleCheckHabit,
  handleDeleteGoal,
  handleDeleteHabit,
  handleDeleteRoutine,
  handleExport,
  handleListGoals,
  handleListHabits,
  handleListRoutines,
  handlePatchTaskMeta,
  handleStreakRepair,
  handleUpsertGoal,
  handleUpsertHabit,
  handleUpsertRoutine,
  handleWeeklyReview,
} from "./routes/productivity.js";
import {
  handleCreateFrogConversation,
  handleDeleteFrogConversation,
  handleFrogChat,
  handleGetFrogChatJob,
  handleGetFrogConversation,
  processFrogChatJob,
  handleImproveFrogPrompt,
  handleListFrogConversations,
  handleListFrogModels,
  handleRenameFrogConversation,
} from "./routes/frog.js";
import { handleHumanize } from "./routes/humanize.js";
import {
  handleCreateFrogProject,
  handleDeleteFrogProject,
  handleGetFrogProject,
  handleListFrogProjects,
  handleUpdateFrogProject,
} from "./routes/frog-projects.js";
import {
  handleGetDatePlan,
  handleListDatePlans,
  handleUpsertDatePlan,
} from "./routes/date-plans.js";
import {
  handleGmailAuthUrl,
  handleGmailDisconnect,
  handleGmailOAuthCallback,
  handleGmailStatus,
  handleGmailSync,
} from "./routes/gmail.js";

async function route(event: APIGatewayProxyEventV2) {
  const method = getMethod(event);
  const path = getPath(event).replace(/\/+$/, "") || "/";

  if (method === "OPTIONS") {
    return noContent(event);
  }

  if (method === "GET" && (path === "/" || path === "/health")) {
    return json(
      200,
      {
        ok: true,
        service: "arins-study-diary-api",
        ai: "bedrock",
        db: "mongodb-atlas",
      },
      event,
    );
  }

  if((method==="GET"||method==="DELETE")&&path==="/auth/account-data")return accountData(event);
  if ((method==="GET"||method==="POST")&&path==="/hsc-quiz")return hscQuiz(event);
  if(method==="POST"&&path==="/interview-meter")return studioMeter(event);
  if(method==="POST"&&path==="/practice-speech")return narrate(event);
  if(method==="POST"&&path==="/interview-voice")return voice(event);
  if ((method==="GET"||method==="POST")&&path==="/practice-tracks")return practiceTracks(event);
  if ((method==="GET"||method==="POST")&&path==="/study-sync")return studySync(event);
  if ((method==="GET"||method==="POST")&&path==="/auth/google")return googleSignin(event);
  if (method === "POST" && path === "/auth/account-mail") return accountMail(event);
  if (method === "POST" && path === "/auth/login") {
    return handleLogin(event);
  }
  if (method === "POST" && path === "/auth/signup") {
    return handleSignup(event);
  }
  if (method === "GET" && path === "/auth/me") {
    return handleMe(event);
  }
  if (method === "POST" && path === "/auth/avatar") {
    return handleUpdateAvatar(event);
  }
  if (method === "POST" && path === "/partner/invite") {
    return handleCreatePartnerInvite(event);
  }
  if (method === "GET" && path === "/partner/invite") {
    return handleGetPartnerInvite(event);
  }
  if (method === "DELETE" && path === "/partner/invite") {
    return handleRevokePartnerInvite(event);
  }
  if (method === "POST" && path === "/partner/accept") {
    return handleAcceptPartnerInvite(event);
  }
  if (method === "DELETE" && path === "/partner") {
    return handleUnlinkPartner(event);
  }
  if (method === "POST" && path === "/extract") {
    return handleExtract(event);
  }
  if (method === "POST" && path === "/upload") {
    return handleUpload(event);
  }
  if (method === "GET" && path === "/plans/draft") return handleDraft(event);
  if (method === "POST" && path === "/plans/confirm") {
    return handleConfirmPlan(event);
  }
  if (method === "GET" && path === "/plans/today") {
    return handleGetToday(event);
  }
  if (method === "GET" && path === "/plans/tomorrow") {
    return handleGetTomorrow(event);
  }
  if (method === "POST" && path === "/tasks/add") {
    return handleAddTask(event);
  }
  if (method === "PATCH" && path.startsWith("/tasks/") && path.endsWith("/meta")) {
    const id = path.slice("/tasks/".length, -"/meta".length);
    return handlePatchTaskMeta(event, id);
  }
  if (method === "PATCH" && path.startsWith("/tasks/")) {
    return handleToggleTask(event, path.slice("/tasks/".length));
  }
  if (method === "POST" && path === "/extract/text") {
    return handleBrainDump(event);
  }
  if (method === "GET" && path === "/routines") {
    return handleListRoutines(event);
  }
  if (method === "POST" && path === "/routines") {
    return handleUpsertRoutine(event);
  }
  if (method === "POST" && path === "/routines/apply") {
    return handleApplyRoutine(event);
  }
  if (method === "DELETE" && path.startsWith("/routines/")) {
    return handleDeleteRoutine(event, path.slice("/routines/".length));
  }
  if (method === "GET" && path === "/review/week") {
    return handleWeeklyReview(event);
  }
  if (method === "POST" && path === "/streak/repair") {
    return handleStreakRepair(event);
  }
  if (method === "GET" && path === "/habits") {
    return handleListHabits(event);
  }
  if (method === "POST" && path === "/habits") {
    return handleUpsertHabit(event);
  }
  if (method === "POST" && path === "/habits/check") {
    return handleCheckHabit(event);
  }
  if (method === "DELETE" && path.startsWith("/habits/")) {
    return handleDeleteHabit(event, path.slice("/habits/".length));
  }
  if (method === "GET" && path === "/goals") {
    return handleListGoals(event);
  }
  if (method === "POST" && path === "/goals") {
    return handleUpsertGoal(event);
  }
  if (method === "DELETE" && path.startsWith("/goals/")) {
    return handleDeleteGoal(event, path.slice("/goals/".length));
  }
  if (method === "GET" && path === "/export") {
    return handleExport(event);
  }
  if (method === "POST" && path === "/rewards/claim") {
    return handleClaimReward(event);
  }
  if (method === "POST" && path === "/rewards/fulfill") {
    return handleFulfillReward(event);
  }
  if (method === "POST" && path === "/rewards/cancel") {
    return handleCancelReward(event);
  }
  if (method === "GET" && path === "/rewards/week") {
    return handleGetWeekProgress(event);
  }
  if (method === "GET" && path === "/money/summary") {
    return handleMoneySummary(event);
  }
  if (method === "GET" && path === "/money/transactions") {
    return handleMoneyList(event);
  }
  if (method === "POST" && path === "/money/transactions") {
    return handleMoneyCreate(event);
  }
  if (method === "PATCH" && path.startsWith("/money/transactions/")) {
    return handleMoneyUpdate(event, path.slice("/money/transactions/".length));
  }
  if (method === "DELETE" && path.startsWith("/money/transactions/")) {
    return handleMoneyDelete(event, path.slice("/money/transactions/".length));
  }
  if (method === "PUT" && path === "/money/budgets") {
    return handleMoneyBudgetsSet(event);
  }
  if (method === "PUT" && path === "/money/month-limit") {
    return handleMoneyMonthLimitSet(event);
  }
  if (method === "POST" && path === "/money/receipt") {
    return handleMoneyReceipt(event);
  }
  if (method === "POST" && path === "/money/extract") {
    return handleMoneyExtract(event);
  }
  if (method === "POST" && path === "/money/advice") {
    return handleMoneyAdvice(event);
  }
  if (method === "PUT" && path === "/admin/features") {
    return handleSetFeatureFlags(event);
  }
  if (method === "GET" && path === "/emon/dashboard") {
    return handleGetEmonDashboard(event);
  }
  if (method === "POST" && path === "/partner/frog-access") return changeFrogAccess(event);
  if (method === "GET" && path === "/partner/today") {
    return handleGetPartnerToday(event);
  }
  if (method === "GET" && path === "/together/leaderboard") {
    return handleGetLeaderboard(event);
  }
  if (method === "GET" && path === "/together/week-digest") {
    return handleWeekDigest(event);
  }
  if (method === "GET" && path === "/together/timeline") {
    return handleTogetherTimeline(event);
  }
  if (method === "GET" && path === "/evening-close") {
    return handleGetEveningClose(event);
  }
  if (method === "POST" && path === "/evening-close") {
    return handlePostEveningClose(event);
  }
  if (method === "GET" && path === "/nudge-prefs") {
    return handleGetNudgePrefs(event);
  }
  if (method === "PUT" && path === "/nudge-prefs") {
    return handleSetNudgePrefs(event);
  }
  if (method === "GET" && path === "/frog/memories") {
    return handleListFrogMemories(event);
  }
  if (method === "POST" && path === "/frog/memories") {
    return handleCreateFrogMemory(event);
  }
  if (method === "DELETE" && path.startsWith("/frog/memories/")) {
    return handleDeleteFrogMemory(event, path.slice("/frog/memories/".length));
  }
  if (method === "GET" && path === "/encouragement") {
    return handleListNotes(event);
  }
  if (method === "POST" && path === "/encouragement") {
    return handleCreateNote(event);
  }
  if (method === "GET" && path === "/gmail/status") {
    return handleGmailStatus(event);
  }
  if (method === "GET" && path === "/gmail/auth-url") {
    return handleGmailAuthUrl(event);
  }
  if (method === "POST" && path === "/gmail/oauth/callback") {
    return handleGmailOAuthCallback(event);
  }
  if (method === "POST" && path === "/gmail/sync") {
    return handleGmailSync(event);
  }
  if (method === "DELETE" && path === "/gmail/connect") {
    return handleGmailDisconnect(event);
  }
  if (method === "GET" && path === "/date-plans/history") {
    return handleListDatePlans(event);
  }
  if (method === "GET" && path === "/date-plans") {
    return handleGetDatePlan(event);
  }
  if (method === "POST" && path === "/date-plans") {
    return handleUpsertDatePlan(event);
  }
  if (method === "GET" && path === "/photos/gallery") {
    return handlePhotoGallery(event);
  }
  if (method === "GET" && path.startsWith("/photos/")) {
    return handleGetPhoto(event, path.slice("/photos/".length));
  }
  if (method === "POST" && path === "/presence") {
    return handlePresence(event);
  }
  if (method === "POST" && path === "/mood") {
    return handleSetMood(event);
  }
  if (method === "POST" && path === "/focus") {
    return handleFocus(event);
  }
  if (method === "GET" && path === "/frog/models") {
    return handleListFrogModels(event);
  }
  if (method === "GET" && path === "/frog/projects") {
    return handleListFrogProjects(event);
  }
  if (method === "POST" && path === "/frog/projects") {
    return handleCreateFrogProject(event);
  }
  if (method === "GET" && path.startsWith("/frog/projects/")) {
    return handleGetFrogProject(event, path.slice("/frog/projects/".length));
  }
  if (method === "PATCH" && path.startsWith("/frog/projects/")) {
    return handleUpdateFrogProject(event, path.slice("/frog/projects/".length));
  }
  if (method === "DELETE" && path.startsWith("/frog/projects/")) {
    return handleDeleteFrogProject(event, path.slice("/frog/projects/".length));
  }
  if (method === "GET" && path === "/frog/conversations") {
    return handleListFrogConversations(event);
  }
  if (method === "POST" && path === "/frog/conversations") {
    return handleCreateFrogConversation(event);
  }
  if (method === "GET" && path.startsWith("/frog/conversations/")) {
    return handleGetFrogConversation(
      event,
      path.slice("/frog/conversations/".length),
    );
  }
  if (method === "PATCH" && path.startsWith("/frog/conversations/")) {
    return handleRenameFrogConversation(
      event,
      path.slice("/frog/conversations/".length),
    );
  }
  if (method === "DELETE" && path.startsWith("/frog/conversations/")) {
    return handleDeleteFrogConversation(
      event,
      path.slice("/frog/conversations/".length),
    );
  }
  if (method === "POST" && path === "/frog/chat") {
    return handleFrogChat(event);
  }
  if (method === "GET" && path.startsWith("/frog/jobs/")) {
    return handleGetFrogChatJob(event, path.slice("/frog/jobs/".length));
  }
  if (method === "POST" && path === "/frog/improve-prompt") {
    return handleImproveFrogPrompt(event);
  }
  if (method === "POST" && path === "/tools/humanize") {
    return handleHumanize(event);
  }
  if (method === "GET" && path === "/wishlist") {
    return handleListWishlist(event);
  }
  if (method === "POST" && path === "/wishlist") {
    return handleCreateWishlistItem(event);
  }
  if (method === "DELETE" && path.startsWith("/wishlist/")) {
    return handleDeleteWishlistItem(event, path.slice("/wishlist/".length));
  }
  if (method === "POST" && path === "/internal/tick-reminders") {
    const secret = (process.env.REMINDER_CRON_SECRET || "").trim();
    const provided =
      event.headers["x-cron-secret"] || event.headers["X-Cron-Secret"];
    // Fail closed: HTTP cron must have a configured secret.
    if (!secret || provided !== secret) {
      return json(401, { error: "Unauthorized" }, event);
    }
    const { tickTaskReminders } = await import("./mail/reminders.js");
    const result = await tickTaskReminders();
    return json(200, { ok: true, ...result }, event);
  }

  return json(404, { error: `No route for ${method} ${path}` }, event);
}

function isHttpApiEvent(event: unknown): event is APIGatewayProxyEventV2 {
  return (
    typeof event === "object" &&
    event !== null &&
    "requestContext" in event &&
    typeof (event as { requestContext?: { http?: unknown } }).requestContext
      ?.http === "object"
  );
}

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    // Background Frog chat worker (API Gateway 30s cannot wait on long replies).
    if (
      !isHttpApiEvent(event) &&
      typeof event === "object" &&
      event !== null &&
      (event as { source?: string }).source === "frogoday.frog-job"
    ) {
      const jobId = String((event as { jobId?: string }).jobId || "");
      await processFrogChatJob(jobId);
      return json(200, { ok: true, source: "frog-job" });
    }

    // Schedule events go to DiaryTickFunction; keep a soft fallback for old wiring.
    if (!isHttpApiEvent(event)) {
      const started = Date.now();
      const { tickTaskReminders } = await import("./mail/reminders.js");
      const result = await tickTaskReminders();
      log.info("tick.legacy", { ...result, ms: Date.now() - started });
      return json(200, { ok: true, source: "schedule-legacy", ...result });
    }

    const started = Date.now();
    const method = getMethod(event);
    const path = getPath(event);
    const res = await route(event);
    const status =
      typeof res === "object" &&
      res !== null &&
      "statusCode" in res &&
      typeof (res as { statusCode: unknown }).statusCode === "number"
        ? (res as { statusCode: number }).statusCode
        : 200;
    log.info("api.request", {
      method,
      path,
      status,
      ms: Date.now() - started,
      requestId: event.requestContext?.requestId,
    });
    return res;
  } catch (err) {
    if (err instanceof ZodError) {
      return json(400, { error: "Invalid request body" }, event as APIGatewayProxyEventV2);
    }
    const statusCode =
      typeof err === "object" &&
      err !== null &&
      "statusCode" in err &&
      typeof (err as { statusCode: unknown }).statusCode === "number"
        ? (err as { statusCode: number }).statusCode
        : 500;
    const message = err instanceof Error ? err.message : "Server error";
    const mongoHint =
      /mongodb|timed out|ECONNREFUSED|Server selection/i.test(message)
        ? " MongoDB Atlas Network Access must allow 0.0.0.0/0 for Lambda."
        : "";
    const promptTooLong = /prompt is too long|maximum context|too many tokens/i.test(
      message,
    );
    log.error("api.error", {
      message,
      statusCode,
      requestId: isHttpApiEvent(event)
        ? event.requestContext?.requestId
        : undefined,
    });
    return json(
      statusCode,
      {
        error: promptTooLong
          ? "This chat got too long (often from generated images). Start a New chat and try again."
          : statusCode === 500
            ? `Server error.${mongoHint}`
            : `${message}${mongoHint}`,
      },
      isHttpApiEvent(event) ? event : undefined,
    );
  }
};
