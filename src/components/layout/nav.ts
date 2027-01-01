export type NavFeature = "diary" | "rewards" | "money";

export const NAV_ITEMS = [
  {
    href: "/today",
    label: "Today",
    short: "Today",
    icon: "home" as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/tomorrow",
    label: "Plan",
    short: "Plan",
    icon: "calendar" as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/frog",
    label: "Frog AI",
    short: "AI",
    icon: "frog" as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/together",
    label: "Together",
    short: "Us",
    icon: "heart" as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/date",
    label: "Date plan",
    short: "Date",
    icon: "heart" as const,
    moreOnly: true as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/rewards",
    label: "Rewards",
    short: "Rewards",
    moreOnly:true,
    icon: "gift" as const,
    feature: "rewards" as const satisfies NavFeature,
  },
  {
    href:"/practice",label:"Practice",short:"Practice",icon:"review" as const,moreOnly:true,feature:"diary" as const,
  },{
    href:"/read",label:"Read",short:"Read",icon:"book" as const,moreOnly:true,feature:"diary" as const,
  },{
    href: "/exam",label:"Exam studio",short:"Exams",icon:"calendar" as const,moreOnly:true,feature:"diary" as const,
  },
  {
    href: "/review",
    label: "Review",
    short: "Review",
    icon: "review" as const,
    moreOnly: true as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/life",
    label: "Habits",
    short: "Habits",
    icon: "life" as const,
    moreOnly: true as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/money",
    label: "Money",
    short: "Money",
    icon: "money" as const,
    /** Hide from bottom tabs — live under Account → More on mobile. */
    moreOnly: true as const,
    feature: "money" as const satisfies NavFeature,
  },
  {
    href: "/plugins",
    label: "Plugins",
    short: "Plugins",
    icon: "plugin" as const,
    moreOnly: true as const,
    feature: "money" as const satisfies NavFeature,
  },
  {
    href: "/humanize",
    label: "Humanizer",
    short: "Human",
    icon: "humanize" as const,
    moreOnly: true as const,
    feature: "diary" as const satisfies NavFeature,
  },
  {
    href: "/emon",
    label: "Admin",
    short: "Admin",
    icon: "admin" as const,
    emonOnly: true as const,
    moreOnly: true as const,
  },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

export type NavItem = (typeof NAV_ITEMS)[number];

export type FeatureFlags = {
  money: boolean;
  rewards: boolean;
  diary: boolean;
};

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  money: true,
  rewards: true,
  diary: true,
};

export function filterNavItems(
  items: readonly NavItem[],
  opts: {
    role?: string | null;
    flags?: Partial<FeatureFlags> | null;
    /** When true, drop moreOnly items (mobile bottom bar). */
    hideMoreOnly?: boolean;
  },
): NavItem[] {
  const flags = { ...DEFAULT_FEATURE_FLAGS, ...opts.flags };
  return items.filter((item) => {
    if ("emonOnly" in item && item.emonOnly && opts.role !== "emon") {
      return false;
    }
    if (opts.hideMoreOnly && "moreOnly" in item && item.moreOnly) {
      return false;
    }
    if ("feature" in item && item.feature) {
      const key = item.feature as NavFeature;
      if (!flags[key]) return false;
    }
    return true;
  });
}
