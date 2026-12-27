export type TaskTag =
  | "HSC"
  | "Medical"
  | "Engineering"
  | "Work"
  | "Gym"
  | "Language"
  | "Reading"
  | "Personal";

/** Arin study track vs Emon professional / life track */
export const ARIN_TAGS: TaskTag[] = [
  "HSC",
  "Medical",
  "Engineering",
  "Language",
  "Personal",
];
export const EMON_TAGS: TaskTag[] = [
  "Work",
  "Gym",
  "Language",
  "Reading",
  "Personal",
];
export const ALL_TASK_TAGS: TaskTag[] = [
  "HSC",
  "Medical",
  "Engineering",
  "Work",
  "Gym",
  "Language",
  "Reading",
  "Personal",
];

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

export type UserRole = "arin" | "emon" | "member";

export type MoodKind = "tired" | "okay" | "sharp";

export interface UserFeatureFlags {
  money: boolean;
  rewards: boolean;
  diary: boolean;
}

export interface FocusStatus {
  taskId: string;
  taskTitle?: string | null;
  minutes: number;
  endsAt: string;
  startedAt: string;
  note?: string | null;
}

export interface WishlistItem {
  id: string;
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
  createdAt: string;
}

export interface DatePlanExtras {
  activity: string;
  whenText: string;
  place?: string | null;
}

export interface StudyTask {
  remind?:boolean;
  id: string;
  title: string;
  tags: TaskTag[];
  isFrog: boolean;
  firstFiveMinutes?: string | null;
  completed: boolean;
  completedAt?: string | null;
  uncertain: boolean;
  sortOrder: number;
  carriedFromDate?: string | null;
}

export interface DailyPlan {
  id: string;
  planDate: string; // YYYY-MM-DD in Asia/Dhaka
  photoPath?: string | null;
  photoUrl?: string | null;
  confirmed: boolean;
  tasks: StudyTask[];
  createdAt: string;
  updatedAt: string;
}

export interface ScoreBreakdown {
  total: number;
  frogPoints: number;
  frogEarned: number;
  otherTaskPoints: number;
  otherTasksEarned: number;
  completedCount: number;
  totalCount: number;
  studyStar: boolean;
  fullPlan: boolean;
  hasPlan: boolean;
}

export interface MotivationalMessage {
  id: number;
  text: string;
  action: string;
  /** Book + author attribution */
  source: string;
}

export interface PointsWallet {
  earned: number;
  spent: number;
  balance: number;
}

export interface RewardRedemption {
  id: string;
  choice: RewardChoice;
  pointsSpent: number;
  tkAmount?: number | null;
  note?: string | null;
  fulfillPhotoId?: string | null;
  datePlan?: DatePlanExtras | null;
  claimedAt: string;
  fulfilled: boolean;
}

export interface WeeklyRewardProgress {
  weekStart: string;
  starDays: string[];
  starCount: number;
  streak?: number;
  unlocked: boolean;
  unlockedSoft: boolean;
  unlockedMid: boolean;
  unlockedHigh: boolean;
  claimed: boolean;
  claimedChoice?: RewardChoice | null;
  fulfilled: boolean;
  fullPlanDaysThisMonth: number;
  dateClaimedThisMonth: boolean;
  /** Date-tier choices already claimed this calendar month. */
  claimedChoicesThisMonth?: RewardChoice[];
  dateEligible: boolean;
  dateMinFullPlans: number;
  wallet: PointsWallet;
  monthEarned: number;
  extraDateCost: number;
  monthProgressPct: number;
  recentClaims: RewardRedemption[];
}

export interface EncouragementNote {
  id: string;
  body: string;
  createdAt: string;
  createdBy: string;
  authorRole?: UserRole | null;
  authorName?: string | null;
}

export interface RewardClaim {
  id: string;
  weekStart: string;
  choice: RewardChoice;
  claimedAt: string;
  fulfilled: boolean;
  fulfilledAt?: string | null;
}

export interface ExtractedTaskDraft {
  remind?:boolean;
  clientId: string;
  title: string;
  tags: TaskTag[];
  isFrog: boolean;
  firstFiveMinutes?: string | null;
  uncertain: boolean;
  confidence?: number;
}

export interface ExtractResult {
  tasks: ExtractedTaskDraft[];
  notes?: string;
  provider: "openai" | "demo";
}

export interface DemoState {
  mode: "demo";
  today: DailyPlan | null;
  tomorrowDraft: {
    photoPreviewUrl: string | null;
    tasks: ExtractedTaskDraft[];
    extracting: boolean;
    extractError: string | null;
  };
  weekly: WeeklyRewardProgress;
  notes: EncouragementNote[];
  claims: RewardClaim[];
}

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
  | "CreditCardPayment";
export type MoneyIncomeCategory =
  | "Salary"
  | "Freelance"
  | "Family"
  | "Gift"
  | "Other";
export type MoneyCategory = MoneyExpenseCategory | MoneyIncomeCategory;

export interface MoneyTransaction {
  id: string;
  person: MoneyPerson;
  kind: MoneyKind;
  amountTk: number;
  category: MoneyCategory;
  note?: string | null;
  date: string;
  monthKey: string;
  ledger?: MoneyLedger | null;
  receiptFileId?: string | null;
  /** Cash / unclear — rename category or note when ready */
  needsReview?: boolean;
  /** gmail | null (manual/sms) */
  source?: string | null;
  /** Bank A/C balance after this txn when known from SMS. */
  balanceAfterTk?: number | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MoneyBudgetItem {
  category: MoneyExpenseCategory;
  limitTk: number;
  spentTk: number;
  leftTk: number;
}

export interface MoneyCreditCardSummary {
  limitTk: number;
  chargedTk: number;
  paidTk: number;
  outstandingTk: number;
  availableTk: number;
  byCategory: Record<string, number>;
}

export interface MoneySummary {
  person: MoneyPerson;
  month: string;
  totals: {
    incomeTk: number;
    expenseTk: number;
    netTk: number;
  };
  /** Absolute bank cash now (from latest SMS balance ± newer txs). */
  currentBalanceTk?: number | null;
  /** Date of the newest bank row used for the balance figure. */
  balanceAsOf?: string | null;
  /** Raw SMS/statement balance before walking newer txs. */
  balanceObservedTk?: number | null;
  creditCard?: MoneyCreditCardSummary;
  byCategory: Record<string, number>;
  budgets: MoneyBudgetItem[];
  /** Overall monthly spend ceiling (preferred for Safe to spend). */
  monthLimitTk?: number;
  /** True when this month has its own saved limit (not just carried suggestion). */
  monthLimitSaved?: boolean;
  monthSpentTk?: number;
  budgetTotalTk: number;
  budgetSpentTk: number;
  budgetLeftTk: number;
  recent: MoneyTransaction[];
}
