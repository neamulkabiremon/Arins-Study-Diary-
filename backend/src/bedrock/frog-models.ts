/**
 * Frog model picker — ChatGPT-style Auto + tier slider.
 * Runs on Amazon Bedrock Claude (not OpenAI); tiers mirror Auto/Light/…/Max UX.
 */

export type FrogModelTier = "auto" | "light" | "balanced" | "strong" | "max";

export type FrogModelInfo = {
  tier: Exclude<FrogModelTier, "auto">;
  family: string;
  label: string;
  blurb: string;
  /** Relative cost hint for UI */
  costLabel: string;
  /** Rough $ per 1M input / output tokens (list-ish, for UI only) */
  approxInPerMTok: number;
  approxOutPerMTok: number;
  modelId: string;
};

const DEFAULTS = {
  light:
    process.env.BEDROCK_HAIKU_MODEL_ID ||
    process.env.BEDROCK_MAIL_MODEL_ID ||
    "us.anthropic.claude-haiku-4-5-20251001-v1:0",
  balanced:
    process.env.BEDROCK_CHAT_MODEL_ID ||
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-6",
  strong:
    process.env.BEDROCK_STRONG_MODEL_ID ||
    process.env.BEDROCK_CHAT_MODEL_ID ||
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-6",
  max:
    process.env.BEDROCK_OPUS_MODEL_ID ||
    "us.anthropic.claude-opus-4-5-20251101-v1:0",
} as const;

/** Slider order: Auto is index 0 on the client; these are the real engines. */
export const FROG_MODEL_CATALOG: Record<
  Exclude<FrogModelTier, "auto">,
  Omit<FrogModelInfo, "modelId"> & { defaultModelId: string }
> = {
  light: {
    tier: "light",
    family: "Claude Haiku",
    label: "Light",
    blurb: "Fast & cheap — short answers, rename, simple drills, tomorrow tasks",
    costLabel: "$",
    approxInPerMTok: 0.8,
    approxOutPerMTok: 4,
    defaultModelId: DEFAULTS.light,
  },
  balanced: {
    tier: "balanced",
    family: "Claude Sonnet",
    label: "Balanced",
    blurb: "Everyday chat — study, French, most coding, vision",
    costLabel: "$$",
    approxInPerMTok: 3,
    approxOutPerMTok: 15,
    defaultModelId: DEFAULTS.balanced,
  },
  strong: {
    tier: "strong",
    family: "Claude Sonnet",
    label: "Strong",
    blurb: "Harder reasoning — multi-step plans, tougher code, long context",
    costLabel: "$$$",
    approxInPerMTok: 3,
    approxOutPerMTok: 15,
    defaultModelId: DEFAULTS.strong,
  },
  max: {
    tier: "max",
    family: "Claude Opus",
    label: "Max",
    blurb: "Top brain — deep debug, hard exams, agent-style planning",
    costLabel: "$$$$",
    approxInPerMTok: 15,
    approxOutPerMTok: 75,
    defaultModelId: DEFAULTS.max,
  },
};

export const FROG_TIER_ORDER: FrogModelTier[] = [
  "auto",
  "light",
  "balanced",
  "strong",
  "max",
];

export function resolveFrogModelId(
  tier: Exclude<FrogModelTier, "auto">,
): string {
  return FROG_MODEL_CATALOG[tier].defaultModelId;
}

export function frogModelPublicInfo(
  tier: Exclude<FrogModelTier, "auto">,
): FrogModelInfo {
  const c = FROG_MODEL_CATALOG[tier];
  return {
    tier: c.tier,
    family: c.family,
    label: c.label,
    blurb: c.blurb,
    costLabel: c.costLabel,
    approxInPerMTok: c.approxInPerMTok,
    approxOutPerMTok: c.approxOutPerMTok,
    modelId: resolveFrogModelId(tier),
  };
}

/** List for GET /frog/models */
export function listFrogModelsForClient() {
  return {
    defaultTier: "auto" as const,
    tiers: FROG_TIER_ORDER.map((tier) => {
      if (tier === "auto") {
        return {
          id: "auto" as const,
          family: "Frog",
          label: "Auto",
          blurb: "Picks Light → Max from your message (ChatGPT-style)",
          costLabel: "varies",
          approxInPerMTok: null,
          approxOutPerMTok: null,
        };
      }
      const info = frogModelPublicInfo(tier);
      return {
        id: info.tier,
        family: info.family,
        label: info.label,
        blurb: info.blurb,
        costLabel: info.costLabel,
        approxInPerMTok: info.approxInPerMTok,
        approxOutPerMTok: info.approxOutPerMTok,
      };
    }),
  };
}

/**
 * Cheap local router (no extra Bedrock call).
 * Mirrors ChatGPT Auto: escalate only when the prompt looks hard.
 */
export function routeFrogModelTier(opts: {
  message: string;
  hasAttachments?: boolean;
  mode?: string;
  regenerate?: boolean;
}): Exclude<FrogModelTier, "auto"> {
  const text = (opts.message || "").trim();
  const lower = text.toLowerCase();
  const len = text.length;

  if (opts.hasAttachments) return len > 800 ? "strong" : "balanced";

  // Image prompts need a solid caption/prompt — never route to Light.
  if (
    /\b(generate|draw|create|make|illustrate|paint|render)\b.{0,40}\b(image|picture|photo|illustration|art)\b/i.test(
      text,
    ) ||
    /\b(image|picture|photo) of\b/i.test(text)
  ) {
    return "balanced";
  }

  const maxHints =
    /\b(architect|refactor entire|multi-?file|prove|derive|optimize algorithm|security audit|deep dive|think hard|step by step carefully|comprehensive analysis)\b/i.test(
      text,
    ) ||
    (len > 2500 &&
      /\b(debug|implement|design|compare|evaluate)\b/i.test(text));
  if (maxHints) return "max";

  const strongHints =
    /\b(debug|stack trace|race condition|typescript error|sql|regex|prove that|derivative|integral|algorithm|system design|unit test|migration)\b/i.test(
      text,
    ) ||
    (opts.mode === "code" && len > 200) ||
    len > 1200;
  if (strongHints) return "strong";

  const lightHints =
    len < 80 ||
    /^(hi|hello|hey|thanks|ok|yes|no|yo|sup)\b/i.test(text) ||
    /\b(add tomorrow|tomorrow'?s? (plan|task|frog)|remind me|rename|translate this word|conjugate|what'?s? \d)\b/i.test(
      lower,
    ) ||
    (opts.mode === "french" && len < 160);
  if (lightHints) return "light";

  if (opts.regenerate && len > 400) return "strong";
  return "balanced";
}

export function parseFrogModelTier(raw: unknown): FrogModelTier {
  if (
    raw === "auto" ||
    raw === "light" ||
    raw === "balanced" ||
    raw === "strong" ||
    raw === "max"
  ) {
    return raw;
  }
  return "auto";
}
