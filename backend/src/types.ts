import type { ObjectId } from "mongodb";

/** Legacy duo roles stay unique; public signups use `member`. */
export type UserRole = "arin" | "emon" | "member";

export type TaskTag =
  | "HSC"
  | "Medical"
  | "Engineering"
  | "Work"
  | "Gym"
  | "Language"
  | "Reading"
  | "Personal";

export type RewardChoice =
  | "date_with_emon"
  | "date_tour_arin"
  | "date_room_arin"
  | "date_with_arin"
  | "chocolate"
  | "outfit"
  | "cash"
  | "makeup"
  | "personal_gift";

export type MoodKind = "tired" | "okay" | "sharp";
export type MoneyPerson = "arin" | "emon";
export type MoneyKind = "income" | "expense";
/** Bank/debit cash vs credit card charges. */
export type MoneyLedger = "bank" | "credit_card";
export type MoneyExpenseCategory =
  | "Food"
  | "Transport"
  | "Housing"
  | "Utilities"
  | "Shopping"
  | "Health"
  | "Education"
  | "Dating"
  | "Personal"
  | "Subscriptions"
  | "Savings"
  | "Other"
  /** Paying the credit card bill from bank (not a shopping category). */
  | "CreditCardPayment";
export type MoneyIncomeCategory =
  | "Salary"
  | "Freelance"
  | "Family"
  | "Gift"
  | "Other";
export type MoneyCategory = MoneyExpenseCategory | MoneyIncomeCategory;

export interface FocusStatus {
  /** Task id, or "free" for open study presence. */
  taskId: string;
  taskTitle?: string | null;
  minutes: number;
  endsAt: Date;
  startedAt: Date;
  /** Soft label shown to partner (“ICT revision”). */
  note?: string | null;
}

/** Emon Admin can toggle these per person (missing = enabled). */
export interface UserFeatureFlags {
  /** Money ledger for this person (Arin or Emon). */
  money: boolean;
  /** Rewards / points claims. */
  rewards: boolean;
  /** Today + Plan Tomorrow diary. */
  diary: boolean;
  interview: boolean;
  french: boolean;
  hsc: boolean;
  awsExam: boolean;
}

export interface UserDoc {
  _id?: ObjectId;
  email: string;
  role: UserRole;
  displayName: string;
  passwordHash: string;
  googleSubject?:string;
  verifiedEmail?:string;
  sessionVersion?:number;
  lastAccountMail?:Date;
  challenge?:{hash:string;email:string;purpose:string;expires:Date};
  /** Compressed JPEG/PNG data URL for profile photo (synced across devices). */
  avatarDataUrl?: string | null;
  /** Reciprocal duo partner (string ObjectId). Legacy arin/emon may omit and fall back by role. */
  partnerId?: string | null;
  pairedAt?: Date | null;
  frogAccess?: {id:string;viewer:string;state:"pending"|"shared"};
  createdAt: Date;
  lastActive?: Date | null;
  moodToday?: MoodKind | null;
  moodDate?: string | null;
  focusStatus?: FocusStatus | null;
  featureFlags?: Partial<UserFeatureFlags> | null;
  /**
   * Soft accountability prefs (missing = safe defaults).
   * partnerNudgeOptIn default false — never spam partner without consent.
   */
  nudgePrefs?: {
    pauseTaskUntil?:string; quietStart?:string; quietEnd?:string;
    penalties?: boolean; taskEmail?:boolean; shareTasks?:boolean; shareNotebook?:boolean;

    /** Email me if tomorrow’s plan isn’t confirmed (default true when diary on). */
    planConfirmEmail?: boolean;
    /** Allow partner to get one gentle nudge about my missing plan (default false). */
    partnerNudgeOptIn?: boolean;
    /** Good morning (~7) + good night (~22) soft mails (default true). */
    dayPartEmail?: boolean;
  } | null;
  /** Routines, habits, goals, streak comebacks — per user. */
  productivity?: {
    routines: Array<{
      id: string;
      name: string;
      tasks: Array<{
        title: string;
        tags: TaskTag[];
        firstFiveMinutes?: string | null;
        isFrog?: boolean;
      }>;
      updatedAt: string;
    }>;
    habits: Array<{
      id: string;
      title: string;
      checks: Record<string, boolean>;
    }>;
    goals: Array<{
      id: string;
      title: string;
      targetNote?: string | null;
      done: boolean;
      createdAt: string;
    }>;
    comebackDates: string[];
  } | null;
}

export interface StudyTaskDoc {
  remind?:boolean;
  id: string;
  title: string;
  tags: TaskTag[];
  isFrog: boolean;
  firstFiveMinutes?: string | null;
  completed: boolean;
  completedAt?: Date | null;
  uncertain: boolean;
  sortOrder: number;
  carriedFromDate?: string | null;
}

export interface DailyPlanDoc {
  lastRemoval?:{task:StudyTaskDoc;index:number;at:Date};
  _id?: ObjectId;
  ownerId: string;
  planDate: string;
  photoFileId?: string | null;
  /** Where bytes live after media migration / dual-write. */
  photoStorage?: "gridfs" | "s3" | "dual" | null;
  photoS3Key?: string | null;
  photoSha256?: string | null;
  confirmed: boolean;
  tasks: StudyTaskDoc[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DailyAwardDoc {
  _id?: ObjectId;
  ownerId: string;
  awardDate: string;
  score: number;
  studyStar: boolean;
  fullPlan: boolean;
  mood?: MoodKind | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RewardClaimDoc {
  _id?: ObjectId;
  ownerId: string;
  weekStart: string;
  /** YYYY-MM Dhaka — Extra Date once per month */
  monthKey?: string;
  choice: RewardChoice;
  /** Points deducted from wallet */
  pointsSpent?: number;
  /** For cash: Tk to give (1 point = 1 Tk) */
  tkAmount?: number | null;
  note?: string | null;
  paymentMethod?: string | null;
  paymentNumber?: string | null;
  datePlan?: {
    activity: string;
    whenText: string;
    place?: string | null;
  } | null;
  fulfillPhotoId?: string | null;
  fulfillPhotoStorage?: "gridfs" | "s3" | "dual" | null;
  fulfillPhotoS3Key?: string | null;
  fulfillPhotoSha256?: string | null;
  claimedAt: Date;
  fulfilled: boolean;
  fulfilledAt?: Date | null;
  fulfilledBy?: string | null;
  /** Soft-cancel returns points; ignored by wallet. */
  cancelled?: boolean;
  cancelledAt?: Date | null;
  cancelledBy?: string | null;
}

export interface WishlistItemDoc {
  _id?: ObjectId;
  ownerId: string;
  choice: Exclude<
    RewardChoice,
    | "cash"
    | "date_with_emon"
    | "date_tour_arin"
    | "date_room_arin"
    | "date_with_arin"
  >;
  label: string;
  url?: string | null;
  createdAt: Date;
}

export interface EncouragementDoc {
  _id?: ObjectId;
  authorId: string;
  /** Stored for quick UI; older rows may omit — list hydrates from users. */
  authorRole?: UserRole;
  authorName?: string;
  body: string;
  createdAt: Date;
}

/** One-time partner invite codes (store hash only). */
export interface PartnerInviteDoc {
  _id?: ObjectId;
  codeHash: string;
  inviterId: string;
  createdAt: Date;
  expiresAt: Date;
  usedBy?: string | null;
  usedAt?: Date | null;
  revokedAt?: Date | null;
}

export interface DatePlanAnswersDoc {
  venue: "home" | "outside" | "either" | null;
  timeOfDay: string[];
  energy: string[];
  food: string[];
  outsidePlaces: string[];
  outsidePlaceOther: string;
  outsideActivities: string[];
  outsideActivityOther: string;
  homeActivities: string[];
  homeActivityOther: string;
  hangouts: string[];
  intimacy: string[];
  openToSurprise: boolean | null;
  notes: string;
  forPartner: string;
}

export interface DatePlanDoc {
  _id?: ObjectId;
  dateKey: string;
  answers: DatePlanAnswersDoc;
  authorId: string;
  authorRole: UserRole;
  authorName: string;
  quizStep?: string | null;
  completed?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MoneyTransactionDoc {
  _id?: ObjectId;
  person: MoneyPerson;
  kind: MoneyKind;
  amountTk: number;
  category: MoneyCategory;
  note?: string | null;
  date: string;
  monthKey: string;
  /** bank = cash/debit; credit_card = card spend (not bank cash until bill paid) */
  ledger?: MoneyLedger | null;
  receiptFileId?: string | null;
  receiptStorage?: "gridfs" | "s3" | "dual" | null;
  receiptS3Key?: string | null;
  receiptSha256?: string | null;
  /** e.g. gmail bank sync */
  source?: string | null;
  /** Gmail message id (dedupe) */
  externalId?: string | null;
  gmailEmail?: string | null;
  /** Parser generation — bump to re-fetch/repair old Gmail rows sparingly. */
  gmailParseVersion?: number | null;
  /** Cash / unclear payee — rename on Money when ready */
  needsReview?: boolean;
  /** Bank A/C balance after this txn (from SMS / statement). */
  balanceAfterTk?: number | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface GmailConnectionDoc {
  _id?: ObjectId;
  userId: string;
  role: UserRole;
  email: string;
  refreshToken: string;
  accessToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  label: string;
  lastSyncAt?: Date | null;
  lastSyncAdded?: number;
  lastSyncSkipped?: number;
  lastSyncUnparsed?: number;
  /** YYYY-MM-DD Asia/Dhaka when daily auto-sync last succeeded */
  lastAutoSyncDhakaDate?: string | null;
  lastAutoSyncAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Index row for S3 / dual photo storage (id matches legacy GridFS file id when dual). */
export interface MediaObjectDoc {
  _id: ObjectId;
  ownerId: string;
  kind: "notebook" | "fulfillment" | "receipt";
  mimeType: string;
  s3Key: string;
  sha256: string;
  bytes: number;
  gridFsId?: string | null;
  storage: "gridfs" | "s3" | "dual";
  planDate?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MoneyBudgetDoc {
  _id?: ObjectId;
  person: MoneyPerson;
  monthKey: string;
  category: MoneyExpenseCategory;
  limitTk: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/** One overall spend ceiling per person per budget month. */
export interface MoneyMonthLimitDoc {
  _id?: ObjectId;
  person: MoneyPerson;
  monthKey: string;
  limitTk: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Learned merchant → category from user edits (Plugin accountant). */
export interface MoneyLabelRuleDoc {
  _id?: ObjectId;
  person: MoneyPerson;
  kind: MoneyKind;
  merchantKey: string;
  category: string;
  sampleLabel: string;
  hitCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface FrogChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
}

export interface FrogChatJobDoc {
  _id?: ObjectId;
  ownerId: string;
  status: "queued" | "running" | "done" | "error";
  prepared: Record<string, unknown>;
  result?: Record<string, unknown> | null;
  error?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FrogConversationDoc {
  _id?: ObjectId;
  ownerId: string;
  /** Optional ChatGPT-style project container */
  projectId?: string | null;
  title: string;
  messages: FrogChatMessage[];
  /** Pin above Recents */
  pinned?: boolean;
  /** Soft-hide from Recents until restored */
  archived?: boolean;
  /** Block rename/delete/move until unlocked */
  locked?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface FrogProjectDoc {
  _id?: ObjectId;
  ownerId: string;
  name: string;
  /** Custom instructions injected into Frog AI system prompt */
  instructions: string;
  pinned: boolean;
  /** Optional emoji/short mark for the list */
  icon?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Durable Frog facts (exam path, weak subjects, preferences). */
export interface FrogMemoryDoc {
  _id?: ObjectId;
  ownerId: string;
  kind: "exam" | "weak" | "habit" | "pref" | "note";
  text: string;
  pinned: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** One evening close ritual per user per Dhaka day. */
export interface EveningCloseDoc {
  _id?: ObjectId;
  ownerId: string;
  closeDate: string;
  finished: string;
  slipped: string;
  lineToPartner: string;
  seededTomorrow: boolean;
  noteSent: boolean;
  createdAt: Date;
  updatedAt: Date;
}
