import { MongoClient, type Db, type Collection, GridFSBucket, ObjectId } from "mongodb";
import type {
  DailyPlanDoc,
  EncouragementDoc,
  DatePlanDoc,
  EveningCloseDoc,
  FrogChatJobDoc,
  FrogConversationDoc,
  FrogMemoryDoc,
  FrogProjectDoc,
  GmailConnectionDoc,
  MediaObjectDoc,
  MoneyBudgetDoc,
  MoneyLabelRuleDoc,
  MoneyMonthLimitDoc,
  MoneyTransactionDoc,
  RewardClaimDoc,
  PartnerInviteDoc,
  UserDoc,
  WishlistItemDoc,
} from "./types.js";

let client: MongoClient | null = null;
let db: Db | null = null;
let indexesReady: Promise<void> | null = null;

export function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes("YOUR_DB_PASSWORD")) {
    throw new Error(
      "MONGODB_URI is missing or still has YOUR_DB_PASSWORD placeholder",
    );
  }
  return uri;
}

export async function getDb(): Promise<Db> {
  if (db) return db;
  const uri = getMongoUri();
  const name = process.env.MONGODB_DB_NAME || "arins_study_diary";
  client = new MongoClient(uri, {
    // Fail fast in Lambda instead of hanging until API Gateway 30s timeout
    serverSelectionTimeoutMS: 8_000,
    connectTimeoutMS: 8_000,
    maxIdleTimeMS: 60_000,
  });
  await client.connect();
  db = client.db(name);
  // Don't block the first request on index creation (cold-start killer).
  indexesReady ??= ensureIndexes(db).catch((err) => {
    console.warn("[mongo] ensureIndexes:", err instanceof Error ? err.message : err);
  });
  return db;
}

async function ensureIndexes(database: Db) {
  // Drop legacy unique-on-all-roles so many `member` accounts can exist.
  try {
    await database.collection("users").dropIndex("role_1");
  } catch {
    /* may already be gone */
  }
  await database.collection<UserDoc>("users").createIndexes([
    { key: { email: 1 }, unique: true },
    {key:{googleSubject:1},unique:true,sparse:true},
    {
      key: { role: 1 },
      unique: true,
      name: "role_legacy_duo_unique",
      partialFilterExpression: { role: { $in: ["arin", "emon"] } },
    },
    {
      key: { partnerId: 1 },
      unique: true,
      name: "partnerId_unique",
      partialFilterExpression: {
        partnerId: { $type: "string" },
      },
    },
  ]);
  await database.collection<PartnerInviteDoc>("partner_invites").createIndexes([
    { key: { codeHash: 1 }, unique: true },
    { key: { inviterId: 1, createdAt: -1 } },
    { key: { expiresAt: 1 } },
  ]);
  await database.collection<DailyPlanDoc>("daily_plans").createIndexes([
    { key: { ownerId: 1, planDate: 1 }, unique: true },
    {key:{"lastRemoval.at":1},sparse:true},
  ]);
  // Points bank allows multiple claims per week; drop legacy unique if present
  try {
    await database.collection("reward_claims").dropIndex("ownerId_1_weekStart_1");
  } catch {
    /* index may not exist */
  }
  await database.collection<RewardClaimDoc>("reward_claims").createIndexes([
    { key: { ownerId: 1, claimedAt: -1 } },
    { key: { ownerId: 1, monthKey: 1, choice: 1 } },
    // Once-per-month date tiers: only one active claim per choice/month
    {
      key: { ownerId: 1, monthKey: 1, choice: 1 },
      unique: true,
      name: "owner_month_choice_active_date_unique",
      partialFilterExpression: {
        cancelled: { $ne: true },
        choice: {
          $in: [
            "date_with_emon",
            "date_with_arin",
            "date_tour_arin",
            "date_room_arin",
          ],
        },
      },
    },
  ]);
  await database.collection("daily_plans").createIndexes([
    { key: { planDate: 1, confirmed: 1 } },
  ]);
  await database.collection("reward_claims").createIndexes([
    { key: { fulfilled: 1, cancelled: 1, claimedAt: -1 } },
  ]);
  await database.collection("daily_awards").createIndexes([
    { key: { ownerId: 1, awardDate: 1 }, unique: true },
    { key: { ownerId: 1, studyStar: 1, awardDate: -1 } },
  ]);
  await database.collection("mail_log").createIndexes([
    { key: { key: 1 }, unique: true },
    { key: { createdAt: -1 } },
  ]);
  await database.collection("encouragement_notes").createIndexes([
    { key: { createdAt: -1 } },
    { key: { authorId: 1, createdAt: -1 } },
  ]);
  await database.collection<WishlistItemDoc>("wishlist_items").createIndexes([
    { key: { ownerId: 1, createdAt: -1 } },
    { key: { ownerId: 1, choice: 1 } },
  ]);
  await database
    .collection<MoneyTransactionDoc>("money_transactions")
    .createIndexes([
      { key: { person: 1, date: -1 } },
      { key: { person: 1, monthKey: 1 } },
      { key: { createdBy: 1, createdAt: -1 } },
      {
        key: { source: 1, externalId: 1 },
        unique: true,
        name: "source_externalId_unique",
        partialFilterExpression: {
          source: { $type: "string" },
          externalId: { $type: "string" },
        },
      },
    ]);
  await database.collection<GmailConnectionDoc>("gmail_connections").createIndexes([
    { key: { userId: 1 }, unique: true },
    { key: { email: 1 } },
  ]);
  await database.collection<MoneyBudgetDoc>("money_budgets").createIndexes([
    { key: { person: 1, monthKey: 1, category: 1 }, unique: true },
    { key: { person: 1, monthKey: 1 } },
  ]);
  await database
    .collection<MoneyMonthLimitDoc>("money_month_limits")
    .createIndexes([
      { key: { person: 1, monthKey: 1 }, unique: true },
    ]);
  await database.collection<MediaObjectDoc>("media_objects").createIndexes([
    { key: { ownerId: 1, createdAt: -1 } },
    { key: { s3Key: 1 }, unique: true },
    { key: { gridFsId: 1 }, sparse: true },
  ]);
  await database.collection<MoneyLabelRuleDoc>("money_label_rules").createIndexes([
    {
      key: { person: 1, kind: 1, merchantKey: 1 },
      unique: true,
      name: "person_kind_merchant_unique",
    },
    { key: { person: 1, updatedAt: -1 } },
  ]);
  await database.collection<FrogChatJobDoc>("frog_chat_jobs").createIndexes([
    { key: { ownerId: 1, createdAt: -1 } },
    { key: { createdAt: 1 }, expireAfterSeconds: 60 * 60 * 24 },
  ]);
  await database
    .collection<FrogConversationDoc>("frog_conversations")
    .createIndexes([
      { key: { ownerId: 1, updatedAt: -1 } },
      { key: { ownerId: 1, createdAt: -1 } },
      { key: { ownerId: 1, projectId: 1, updatedAt: -1 } },
      { key: { ownerId: 1, pinned: -1, updatedAt: -1 } },
      { key: { ownerId: 1, archived: 1, updatedAt: -1 } },
    ]);
  await database.collection<FrogProjectDoc>("frog_projects").createIndexes([
    { key: { ownerId: 1, pinned: -1, updatedAt: -1 } },
    { key: { ownerId: 1, name: 1 } },
  ]);
  await database.collection<FrogMemoryDoc>("frog_memories").createIndexes([
    { key: { ownerId: 1, pinned: -1, updatedAt: -1 } },
    { key: { ownerId: 1, kind: 1, updatedAt: -1 } },
  ]);
  await database.collection<EveningCloseDoc>("evening_closes").createIndexes([
    { key: { ownerId: 1, closeDate: 1 }, unique: true },
    { key: { closeDate: -1 } },
  ]);
  // One saved plan per person per date (keyed by authorId so members don't collide).
  try {
    await database.collection("date_plans").dropIndex("dateKey_1");
  } catch {
    /* legacy unique may not exist */
  }
  try {
    await database.collection("date_plans").dropIndex("dateKey_authorRole_unique");
  } catch {
    /* may not exist yet */
  }
  await database.collection<DatePlanDoc>("date_plans").createIndexes([
    {
      key: { dateKey: 1, authorId: 1 },
      unique: true,
      name: "dateKey_authorId_unique",
    },
    { key: { dateKey: 1, updatedAt: -1 } },
    { key: { updatedAt: -1 } },
  ]);
}

export async function users(): Promise<Collection<UserDoc>> {
  return (await getDb()).collection<UserDoc>("users");
}

export async function plans(): Promise<Collection<DailyPlanDoc>> {
  return (await getDb()).collection<DailyPlanDoc>("daily_plans");
}

export async function awards() {
  return (await getDb()).collection("daily_awards");
}

export async function claims(): Promise<Collection<RewardClaimDoc>> {
  return (await getDb()).collection<RewardClaimDoc>("reward_claims");
}

export async function notes(): Promise<Collection<EncouragementDoc>> {
  return (await getDb()).collection<EncouragementDoc>("encouragement_notes");
}

export async function wishlist(): Promise<Collection<WishlistItemDoc>> {
  return (await getDb()).collection<WishlistItemDoc>("wishlist_items");
}

export async function photoBucket(): Promise<GridFSBucket> {
  const database = await getDb();
  return new GridFSBucket(database, { bucketName: "notebook_photos" });
}

export async function moneyTransactions(): Promise<Collection<MoneyTransactionDoc>> {
  return (await getDb()).collection<MoneyTransactionDoc>("money_transactions");
}

export async function moneyBudgets(): Promise<Collection<MoneyBudgetDoc>> {
  return (await getDb()).collection<MoneyBudgetDoc>("money_budgets");
}

export async function moneyMonthLimits(): Promise<
  Collection<MoneyMonthLimitDoc>
> {
  return (await getDb()).collection<MoneyMonthLimitDoc>("money_month_limits");
}

export async function mediaObjects(): Promise<Collection<MediaObjectDoc>> {
  return (await getDb()).collection<MediaObjectDoc>("media_objects");
}

export async function frogChatJobs(): Promise<Collection<FrogChatJobDoc>> {
  return (await getDb()).collection<FrogChatJobDoc>("frog_chat_jobs");
}

export async function frogConversations(): Promise<
  Collection<FrogConversationDoc>
> {
  return (await getDb()).collection<FrogConversationDoc>("frog_conversations");
}

export async function frogProjects(): Promise<Collection<FrogProjectDoc>> {
  return (await getDb()).collection<FrogProjectDoc>("frog_projects");
}

export async function frogMemories(): Promise<Collection<FrogMemoryDoc>> {
  return (await getDb()).collection<FrogMemoryDoc>("frog_memories");
}

export async function eveningCloses(): Promise<Collection<EveningCloseDoc>> {
  return (await getDb()).collection<EveningCloseDoc>("evening_closes");
}

export async function datePlans(): Promise<Collection<DatePlanDoc>> {
  return (await getDb()).collection<DatePlanDoc>("date_plans");
}

export async function gmailConnections(): Promise<
  Collection<GmailConnectionDoc>
> {
  return (await getDb()).collection<GmailConnectionDoc>("gmail_connections");
}

export async function moneyLabelRules(): Promise<
  Collection<MoneyLabelRuleDoc>
> {
  return (await getDb()).collection<MoneyLabelRuleDoc>("money_label_rules");
}

export async function partnerInvites(): Promise<
  Collection<PartnerInviteDoc>
> {
  return (await getDb()).collection<PartnerInviteDoc>("partner_invites");
}

export { ObjectId };
