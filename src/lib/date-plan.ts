/** Date planner quiz — both answer one question at a time; saved for later. */

export const DATE_PLAN_KEY = "2026-12-04";
export const DATE_PLAN_LABEL = "4 December 2026";

export type DateVenue = "home" | "outside" | "either";

export type TimeOfDayId =
  | "morning"
  | "afternoon"
  | "evening"
  | "night"
  | "flexible";

export type EnergyId = "chill" | "cozy" | "fun" | "adventure";

export type FoodId =
  | "cafe"
  | "restaurant"
  | "home_cook"
  | "street"
  | "dessert"
  | "skip";

export type OutsidePlaceId =
  | "gulshan"
  | "dhanmondi"
  | "old_dhaka"
  | "bashundhara"
  | "hatirjheel"
  | "banani"
  | "uttara"
  | "motijheel"
  | "other";

export type OutsideActivityId =
  | "cafe"
  | "walk"
  | "movie"
  | "restaurant"
  | "park"
  | "shopping"
  | "street_food"
  | "photos"
  | "bookstore"
  | "ferry_or_lake"
  | "other";

export type HomeActivityId =
  | "taste_cooking"
  | "cook_together"
  | "movie_night"
  | "tea_and_chill"
  | "music"
  | "games"
  | "study_together"
  | "bake"
  | "playlist"
  | "other";

export type HangoutId =
  | "talking"
  | "laughing"
  | "hugs"
  | "holding_hands"
  | "soft_kiss"
  | "take_photos"
  | "just_together"
  | "deep_talk"
  | "silly_mode";

/** Mutual intimacy preference for the date — not legal consent proof. */
export type IntimacyId =
  | "not_tonight"
  | "cuddles_only"
  | "more_kissing"
  | "see_how_we_feel"
  | "intimate_if_both_want"
  | "want_sex";

export type DatePlanAnswers = {
  venue: DateVenue | null;
  timeOfDay: TimeOfDayId[];
  energy: EnergyId[];
  food: FoodId[];
  outsidePlaces: OutsidePlaceId[];
  outsidePlaceOther: string;
  outsideActivities: OutsideActivityId[];
  outsideActivityOther: string;
  homeActivities: HomeActivityId[];
  homeActivityOther: string;
  hangouts: HangoutId[];
  intimacy: IntimacyId[];
  openToSurprise: boolean | null;
  notes: string;
  forPartner: string;
};

export type DatePlanRecord = {
  id: string;
  dateKey: string;
  answers: DatePlanAnswers;
  authorId: string;
  authorRole: "arin" | "emon" | "member";
  authorName: string;
  createdAt: string;
  updatedAt: string;
};

export const EMPTY_ANSWERS: DatePlanAnswers = {
  venue: null,
  timeOfDay: [],
  energy: [],
  food: [],
  outsidePlaces: [],
  outsidePlaceOther: "",
  outsideActivities: [],
  outsideActivityOther: "",
  homeActivities: [],
  homeActivityOther: "",
  hangouts: [],
  intimacy: [],
  openToSurprise: null,
  notes: "",
  forPartner: "",
};

export const VENUE_OPTIONS: { id: DateVenue; title: string; blurb: string }[] = [
  {
    id: "home",
    title: "Emon’s home",
    blurb: "A cozy day in — cooking, tea, movies, soft time together.",
  },
  {
    id: "outside",
    title: "Travel & explore together",
    blurb: "Go out in Dhaka — pick places and what you want to explore.",
  },
  {
    id: "either",
    title: "I’m happy either way",
    blurb: "Home or outside — match whatever the other person loves.",
  },
];

export const TIME_OPTIONS: { id: TimeOfDayId; label: string }[] = [
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
  { id: "flexible", label: "Flexible" },
];

export const ENERGY_OPTIONS: { id: EnergyId; label: string }[] = [
  { id: "chill", label: "Super chill" },
  { id: "cozy", label: "Cozy & soft" },
  { id: "fun", label: "Fun & lively" },
  { id: "adventure", label: "Little adventure" },
];

export const FOOD_OPTIONS: { id: FoodId; label: string }[] = [
  { id: "cafe", label: "Café" },
  { id: "restaurant", label: "Restaurant" },
  { id: "home_cook", label: "Home cooking" },
  { id: "street", label: "Street food" },
  { id: "dessert", label: "Dessert / sweets" },
  { id: "skip", label: "Not about food" },
];

export const OUTSIDE_PLACES: { id: OutsidePlaceId; label: string }[] = [
  { id: "gulshan", label: "Gulshan" },
  { id: "dhanmondi", label: "Dhanmondi" },
  { id: "old_dhaka", label: "Old Dhaka" },
  { id: "bashundhara", label: "Bashundhara" },
  { id: "hatirjheel", label: "Hatirjheel" },
  { id: "banani", label: "Banani" },
  { id: "uttara", label: "Uttara" },
  { id: "motijheel", label: "Motijheel / downtown" },
  { id: "other", label: "Somewhere else" },
];

export const OUTSIDE_ACTIVITIES: { id: OutsideActivityId; label: string }[] = [
  { id: "cafe", label: "Café & chill" },
  { id: "walk", label: "Walk / riverside" },
  { id: "movie", label: "Movie" },
  { id: "restaurant", label: "Nice meal" },
  { id: "park", label: "Park time" },
  { id: "shopping", label: "Light shopping" },
  { id: "street_food", label: "Street food" },
  { id: "photos", label: "Take cute photos" },
  { id: "bookstore", label: "Bookstore / café browse" },
  { id: "ferry_or_lake", label: "Lake / water view" },
  { id: "other", label: "Something else" },
];

export const HOME_ACTIVITIES: { id: HomeActivityId; label: string }[] = [
  { id: "taste_cooking", label: "Taste Emon’s cooking" },
  { id: "cook_together", label: "Cook together" },
  { id: "movie_night", label: "Movie night" },
  { id: "tea_and_chill", label: "Tea & chill" },
  { id: "music", label: "Music together" },
  { id: "games", label: "Games" },
  { id: "study_together", label: "Soft study side-by-side" },
  { id: "bake", label: "Bake something sweet" },
  { id: "playlist", label: "Make a shared playlist" },
  { id: "other", label: "Something else" },
];

export const HANGOUT_OPTIONS: { id: HangoutId; label: string }[] = [
  { id: "talking", label: "Lots of talking" },
  { id: "deep_talk", label: "Deep / heart talk" },
  { id: "laughing", label: "Laughing & joking" },
  { id: "silly_mode", label: "Silly mode" },
  { id: "hugs", label: "Hugs" },
  { id: "holding_hands", label: "Holding hands" },
  { id: "soft_kiss", label: "Soft kiss (cheek / forehead)" },
  { id: "take_photos", label: "Take photos together" },
  { id: "just_together", label: "Just be together quietly" },
];

export const INTIMACY_OPTIONS: {
  id: IntimacyId;
  title: string;
  blurb: string;
}[] = [
  {
    id: "not_tonight",
    title: "Not tonight",
    blurb: "Keep it sweet — no sex this date.",
  },
  {
    id: "cuddles_only",
    title: "Cuddles only",
    blurb: "Close and cozy, nothing more.",
  },
  {
    id: "more_kissing",
    title: "More kissing",
    blurb: "Kissing and affection — stop there.",
  },
  {
    id: "see_how_we_feel",
    title: "See how we feel",
    blurb: "Decide together in the moment.",
  },
  {
    id: "intimate_if_both_want",
    title: "Intimate if we both want",
    blurb: "Only if it still feels good for both of us.",
  },
  {
    id: "want_sex",
    title: "I want sex",
    blurb: "I’d like sex to be part of this date — only with a real yes.",
  },
];

export type QuizStepId =
  | "welcome"
  | "venue"
  | "time"
  | "energy"
  | "food"
  | "home"
  | "places"
  | "outside_acts"
  | "hangout"
  | "intimacy"
  | "surprise"
  | "notes"
  | "for_partner"
  | "review";

export function buildQuizSteps(venue: DateVenue | null): QuizStepId[] {
  const steps: QuizStepId[] = ["welcome", "venue", "time", "energy", "food"];
  if (venue === "home" || venue === "either" || !venue) {
    steps.push("home");
  }
  if (venue === "outside" || venue === "either" || !venue) {
    steps.push("places", "outside_acts");
  }
  steps.push(
    "hangout",
    "intimacy",
    "surprise",
    "notes",
    "for_partner",
    "review",
  );
  return steps;
}

export function toggleId<T extends string>(list: T[], id: T): T[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function labelsFor<T extends string>(
  ids: T[],
  opts: { id: T; label: string }[],
): string {
  return ids
    .map((id) => opts.find((x) => x.id === id)?.label ?? id)
    .filter(Boolean)
    .join(", ");
}

export function summarizeAnswers(a: DatePlanAnswers): string[] {
  const lines: string[] = [];
  if (a.venue === "home") lines.push("Venue: Emon’s home");
  else if (a.venue === "outside") {
    lines.push("Venue: Travel & explore together");
  } else if (a.venue === "either") lines.push("Venue: Happy either way");

  if (a.timeOfDay.length) {
    lines.push(`When: ${labelsFor(a.timeOfDay, TIME_OPTIONS)}`);
  }
  if (a.energy.length) {
    lines.push(`Vibe: ${labelsFor(a.energy, ENERGY_OPTIONS)}`);
  }
  if (a.food.length) {
    lines.push(`Food: ${labelsFor(a.food, FOOD_OPTIONS)}`);
  }

  if (a.venue === "home" || a.venue === "either") {
    if (a.homeActivities.length) {
      lines.push(
        `Home activities: ${labelsFor(a.homeActivities, HOME_ACTIVITIES)}`,
      );
    }
    if (a.homeActivityOther.trim()) {
      lines.push(`Also at home: ${a.homeActivityOther.trim()}`);
    }
  }
  if (a.venue === "outside" || a.venue === "either") {
    if (a.outsidePlaces.length) {
      lines.push(`Where: ${labelsFor(a.outsidePlaces, OUTSIDE_PLACES)}`);
    }
    if (a.outsidePlaceOther.trim()) {
      lines.push(`Other place: ${a.outsidePlaceOther.trim()}`);
    }
    if (a.outsideActivities.length) {
      lines.push(
        `Explore: ${labelsFor(a.outsideActivities, OUTSIDE_ACTIVITIES)}`,
      );
    }
    if (a.outsideActivityOther.trim()) {
      lines.push(`Also outside: ${a.outsideActivityOther.trim()}`);
    }
  }

  if (a.hangouts.length) {
    lines.push(`Together: ${labelsFor(a.hangouts, HANGOUT_OPTIONS)}`);
  }
  if (a.intimacy.length) {
    const inti = a.intimacy
      .map((id) => INTIMACY_OPTIONS.find((x) => x.id === id)?.title ?? id)
      .join(", ");
    lines.push(`Intimacy preference: ${inti}`);
  }
  if (a.openToSurprise === true) lines.push("Open to a sweet surprise");
  if (a.openToSurprise === false) lines.push("Prefer a planned date");
  if (a.notes.trim()) lines.push(`Notes: ${a.notes.trim()}`);
  if (a.forPartner.trim()) lines.push(`For you: ${a.forPartner.trim()}`);
  return lines;
}

export function stepCanContinue(
  step: QuizStepId,
  a: DatePlanAnswers,
): boolean {
  switch (step) {
    case "welcome":
      return true;
    case "venue":
      return a.venue != null;
    case "time":
      return a.timeOfDay.length > 0;
    case "energy":
      return a.energy.length > 0;
    case "food":
      return a.food.length > 0;
    case "home":
      return (
        a.homeActivities.length > 0 || a.homeActivityOther.trim().length > 0
      );
    case "places":
      return (
        a.outsidePlaces.length > 0 || a.outsidePlaceOther.trim().length > 0
      );
    case "outside_acts":
      return (
        a.outsideActivities.length > 0 ||
        a.outsideActivityOther.trim().length > 0
      );
    case "hangout":
      return a.hangouts.length > 0;
    case "intimacy":
      return a.intimacy.length > 0;
    case "surprise":
      return a.openToSurprise !== null;
    case "notes":
    case "for_partner":
    case "review":
      return true;
    default:
      return false;
  }
}

export function answersReady(a: DatePlanAnswers): boolean {
  return (
    a.venue != null &&
    a.intimacy.length > 0 &&
    (a.hangouts.length > 0 ||
      a.homeActivities.length > 0 ||
      a.outsideActivities.length > 0 ||
      a.timeOfDay.length > 0)
  );
}

export function normalizeAnswers(
  raw: Partial<DatePlanAnswers> | null | undefined,
): DatePlanAnswers {
  return {
    ...EMPTY_ANSWERS,
    ...raw,
    venue: raw?.venue ?? null,
    timeOfDay: raw?.timeOfDay ?? [],
    energy: raw?.energy ?? [],
    food: raw?.food ?? [],
    outsidePlaces: raw?.outsidePlaces ?? [],
    outsidePlaceOther: raw?.outsidePlaceOther ?? "",
    outsideActivities: raw?.outsideActivities ?? [],
    outsideActivityOther: raw?.outsideActivityOther ?? "",
    homeActivities: raw?.homeActivities ?? [],
    homeActivityOther: raw?.homeActivityOther ?? "",
    hangouts: raw?.hangouts ?? [],
    intimacy: raw?.intimacy ?? [],
    openToSurprise:
      typeof raw?.openToSurprise === "boolean" ? raw.openToSurprise : null,
    notes: raw?.notes ?? "",
    forPartner: raw?.forPartner ?? "",
  };
}
