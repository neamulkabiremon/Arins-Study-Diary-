import { z } from "zod";

export const taskTagSchema = z.enum([
  "HSC",
  "Medical",
  "Engineering",
  "Work",
  "Gym",
  "Language",
  "Reading",
  "Personal",
]);

const ALLOWED_TAGS = new Set([
  "HSC",
  "Medical",
  "Engineering",
  "Work",
  "Gym",
  "Language",
  "Reading",
  "Personal",
]);

const looseTags = z
  .array(z.string())
  .optional()
  .default([])
  .transform((tags) =>
    tags.filter((t): t is z.infer<typeof taskTagSchema> => ALLOWED_TAGS.has(t)),
  );

export const extractedTaskSchema = z.object({
  title: z.string().min(1).max(300),
  tags: looseTags,
  isFrogCandidate: z.boolean().optional().default(false),
  firstFiveMinutes: z.string().max(300).nullable().optional(),
  uncertain: z.boolean().optional().default(false),
  confidence: z.number().min(0).max(1).optional().catch(undefined),
});

export const extractResponseSchema = z.object({
  tasks: z.array(extractedTaskSchema).max(40),
  notes: z.string().max(800).optional(),
});

export type ExtractResponse = z.infer<typeof extractResponseSchema>;

export interface ExtractedTaskDraft {
  clientId: string;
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
  uncertain: boolean;
  confidence?: number;
}

export const AI_DATA_NOTICE =
  "Sent to Bedrock: notebook photo bytes + extraction instructions only. Not sent: account identity, other days' plans, or reward history.";

export const confirmPlanSchema = z.object({
  draftOnly: z.boolean().optional(),
  expectedRevision: z.string().datetime().nullable().optional(),
  planDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  photoPath: z.string().nullable().optional(),
  tasks: z
    .array(
      z.object({
        clientId: z.string().max(150).optional(),
        remind:z.boolean().optional(),
        title: z.string().trim().min(1).max(200),
        tags: z.array(taskTagSchema),
        isFrog: z.boolean(),
        firstFiveMinutes: z.string().max(200).nullable().optional(),
        uncertain: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(30),
});

export const toggleTaskSchema = z.object({
  completed: z.boolean(),
});

export const claimSchema = z.object({
  choice: z.enum([
    "date_with_emon",
    "date_tour_arin",
    "date_room_arin",
    "date_with_arin",
    "chocolate",
    "outfit",
    "cash",
    "makeup",
    "personal_gift",
  ]),
  /** For cash: points to withdraw (1 point = 1 Tk). */
  amount: z.number().int().positive().optional(),
  /** Preference note (especially for cash / treats). */
  note: z.string().max(500).optional(),
  paymentMethod: z.enum(["bkash", "rocket", "nagad", "other"]).optional(),
  paymentNumber: z.string().max(40).optional(),
  datePlan: z
    .object({
      activity: z.string().min(1).max(200),
      whenText: z.string().min(1).max(120),
      place: z.string().max(200).optional().nullable(),
    })
    .optional(),
});

export const fulfillSchema = z.object({
  claimId: z.string().min(1),
  photoFileId: z.string().min(1).optional(),
});

export const cancelClaimSchema = z.object({
  claimId: z.string().min(1),
});

export const moodSchema = z.object({
  mood: z.enum(["tired", "okay", "sharp"]),
});

export const focusSchema = z.object({
  action: z.enum(["start", "clear"]),
  /** Omit or "free" for open study presence (Together). */
  taskId: z.string().min(1).max(80).optional(),
  taskTitle: z.string().max(300).optional().nullable(),
  minutes: z
    .union([z.literal(2), z.literal(25), z.literal(50), z.literal(15)])
    .optional(),
  note: z.string().max(120).optional().nullable(),
});

export const eveningCloseSchema = z.object({
  finished: z.string().max(500).optional().default(""),
  slipped: z.string().max(500).optional().default(""),
  lineToPartner: z.string().max(400).optional().default(""),
  /** Copy incomplete today tasks onto tomorrow (unconfirmed draft). */
  seedTomorrow: z.boolean().optional().default(true),
  /** Also post lineToPartner as an encouragement note (emails partner). */
  sendToPartner: z.boolean().optional().default(false),
});

export const frogMemorySchema = z.object({
  kind: z.enum(["exam", "weak", "habit", "pref", "note"]).default("note"),
  text: z.string().min(1).max(500),
  pinned: z.boolean().optional().default(false),
});

const quietTime=z.string().regex(/^(?:([01]\d|2[0-3]):[0-5]\d)?$/).optional();
export const nudgePrefsSchema = z.object({
  pauseTaskUntil:z.union([z.literal(""),z.string().date()]).optional(),quietStart:quietTime,quietEnd:quietTime,penalties:z.boolean().optional(),taskEmail:z.boolean().optional(),shareTasks:z.boolean().optional(),shareNotebook:z.boolean().optional(),
  planConfirmEmail: z.boolean().optional(),
  partnerNudgeOptIn: z.boolean().optional(),
  /** Good morning (~7) + good night (~22) Duo-feel mails (default on). */
  dayPartEmail: z.boolean().optional(),
});

export const addTaskSchema = z.object({
  title: z.string().min(1).max(200),
  planDate: z
    .union([
      z.literal("today"),
      z.literal("tomorrow"),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ])
    .optional(),
  tags: z.array(taskTagSchema).max(5).optional(),
  isFrog: z.boolean().optional(),
  firstFiveMinutes: z.string().max(200).nullable().optional(),
  /** Optional "9:00" / "09:00–10:00" prefix for time blocks */
  startTime: z.string().max(32).optional().nullable(),
});

export const brainDumpSchema = z.object({
  text: z.string().min(3).max(8000),
});

export const routineUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1).max(80),
  tasks: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        tags: z.array(taskTagSchema).default(["Personal"]),
        firstFiveMinutes: z.string().max(200).nullable().optional(),
        isFrog: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(20),
});

export const habitUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1).max(120),
});

export const habitCheckSchema = z.object({
  habitId: z.string().min(1),
  checked: z.boolean(),
});

export const goalUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1).max(200),
  targetNote: z.string().max(300).nullable().optional(),
  done: z.boolean().optional(),
});

export const wishlistCreateSchema = z.object({
  choice: z.enum(["chocolate", "makeup", "outfit", "personal_gift"]),
  label: z.string().min(1).max(200),
  url: z
    .string()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => {
      const s = (v || "").trim();
      if (!s) return null;
      try {
        // eslint-disable-next-line no-new
        new URL(s);
        return s;
      } catch {
        return null;
      }
    }),
});

export const noteSchema = z.object({
  body: z.string().min(1).max(500),
});

export const extractBodySchema = z.object({
  mimeType: z
    .string()
    .optional()
    .transform((v) => {
      const m = (v || "image/jpeg").toLowerCase().trim();
      if (m === "image/jpg" || m === "jpg" || m === "jpeg" || m === "") {
        return "image/jpeg" as const;
      }
      if (m === "image/png" || m === "png") return "image/png" as const;
      if (m === "image/webp" || m === "webp") return "image/webp" as const;
      if (m === "image/heic" || m === "heic") return "image/heic" as const;
      if (m === "image/heif" || m === "heif") return "image/heif" as const;
      // Default: treat unknown image/* as jpeg for Bedrock
      return "image/jpeg" as const;
    }),
  /** Base64-encoded image bytes (no data: URL prefix). Max ~8 MB decoded. */
  data: z.string().min(1),
});

export const uploadBodySchema = extractBodySchema;

export const moneyPersonSchema = z.enum(["arin", "emon"]);
export const moneyKindSchema = z.enum(["income", "expense"]);
export const moneyLedgerSchema = z.enum(["bank", "credit_card"]);
export const moneyExpenseCategorySchema = z.enum([
  "Food",
  "Transport",
  "Housing",
  "Utilities",
  "Shopping",
  "Health",
  "Education",
  "Dating",
  "Personal",
  "Subscriptions",
  "Savings",
  "Other",
  "CreditCardPayment",
]);
export const moneyIncomeCategorySchema = z.enum([
  "Salary",
  "Freelance",
  "Family",
  "Gift",
  "Other",
]);
export const moneyCategorySchema = z.union([
  moneyExpenseCategorySchema,
  moneyIncomeCategorySchema,
]);

export const moneySummaryQuerySchema = z.object({
  person: moneyPersonSchema,
  month: z.string().regex(/^\d{4}-\d{2}$/),
});

export const moneyListQuerySchema = moneySummaryQuerySchema;

export const moneyTransactionCreateSchema = z
  .object({
    person: moneyPersonSchema,
    kind: moneyKindSchema,
    amountTk: z.number().positive().max(10_000_000),
    category: moneyCategorySchema,
    note: z.string().max(500).optional().nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ledger: moneyLedgerSchema.optional().nullable(),
    receiptFileId: z.string().min(1).max(120).optional().nullable(),
    /** Bank A/C balance after this txn (from SMS “Balance TK …”). */
    balanceAfterTk: z.number().min(0).max(100_000_000).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (
      v.kind === "expense" &&
      !(moneyExpenseCategorySchema.options as readonly string[]).includes(v.category)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expense category is invalid.",
        path: ["category"],
      });
    }
    if (
      v.kind === "income" &&
      !(moneyIncomeCategorySchema.options as readonly string[]).includes(v.category)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Income category is invalid.",
        path: ["category"],
      });
    }
  });

export const moneyTransactionUpdateSchema = z
  .object({
    person: moneyPersonSchema.optional(),
    kind: moneyKindSchema.optional(),
    amountTk: z.number().positive().max(10_000_000).optional(),
    category: moneyCategorySchema.optional(),
    note: z.string().max(500).optional().nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    ledger: moneyLedgerSchema.optional().nullable(),
    receiptFileId: z.string().min(1).max(120).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (!v.kind || !v.category) return;
    if (
      v.kind === "expense" &&
      !(moneyExpenseCategorySchema.options as readonly string[]).includes(v.category)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expense category is invalid.",
        path: ["category"],
      });
    }
    if (
      v.kind === "income" &&
      !(moneyIncomeCategorySchema.options as readonly string[]).includes(v.category)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Income category is invalid.",
        path: ["category"],
      });
    }
  });

export const moneyBudgetsSetSchema = z.object({
  person: moneyPersonSchema,
  month: z.string().regex(/^\d{4}-\d{2}$/),
  budgets: z
    .array(
      z.object({
        category: moneyExpenseCategorySchema,
        limitTk: z.number().nonnegative().max(10_000_000),
      }),
    )
    .max(20),
});

/** Overall monthly spending ceiling (Safe to spend). */
export const moneyMonthLimitSetSchema = z.object({
  person: moneyPersonSchema,
  month: z.string().regex(/^\d{4}-\d{2}$/),
  limitTk: z.number().nonnegative().max(50_000_000),
});

export const moneyAdviceBodySchema = z.object({
  person: moneyPersonSchema,
  month: z.string().regex(/^\d{4}-\d{2}$/),
});

/** Screenshot (receipt / SMS / bank / bKash) and/or pasted message text. */
export const moneyExtractBodySchema = z
  .object({
    person: moneyPersonSchema,
    mimeType: extractBodySchema.shape.mimeType.optional(),
    data: z.string().min(1).optional(),
    text: z.string().max(8000).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    const hasImage = Boolean(v.data && v.data.length > 0);
    const hasText = Boolean(v.text && v.text.trim().length > 0);
    if (!hasImage && !hasText) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide a screenshot and/or pasted message text.",
      });
    }
  });

export const featureFlagsSchema = z.object({
  money: z.boolean(),
  rewards: z.boolean(),
  diary: z.boolean(),
  interview: z.boolean().optional(),
  french: z.boolean().optional(),
  hsc: z.boolean().optional(),
  awsExam: z.boolean().optional(),
});

export const adminFeatureFlagsSchema = z.object({
  userId: z.string().min(1),
  features: featureFlagsSchema,
});

/** Date planner prefs (intimacy = mutual preference share, not legal consent). */
export const datePlanAnswersSchema = z.object({
  venue: z.enum(["home", "outside", "either"]).nullable(),
  timeOfDay: z.array(z.string().max(40)).max(12).default([]),
  energy: z.array(z.string().max(40)).max(12).default([]),
  food: z.array(z.string().max(40)).max(12).default([]),
  outsidePlaces: z.array(z.string().max(40)).max(12).default([]),
  outsidePlaceOther: z.string().max(200).default(""),
  outsideActivities: z.array(z.string().max(40)).max(12).default([]),
  outsideActivityOther: z.string().max(200).default(""),
  homeActivities: z.array(z.string().max(40)).max(12).default([]),
  homeActivityOther: z.string().max(200).default(""),
  hangouts: z.array(z.string().max(40)).max(12).default([]),
  intimacy: z.array(z.string().max(40)).max(12).default([]),
  openToSurprise: z.boolean().nullable().default(null),
  notes: z.string().max(1000).default(""),
  forPartner: z.string().max(1000).default(""),
});

export const datePlanUpsertSchema = z.object({
  dateKey: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .default("2026-12-04"),
  answers: datePlanAnswersSchema,
  /** Resume one-question quiz after refresh. */
  quizStep: z.string().max(40).optional().nullable(),
  /** false = still answering; true = finished review save. */
  completed: z.boolean().optional().default(false),
});
