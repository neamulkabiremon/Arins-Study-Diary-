export const NAV_ITEMS = [
  {
    href: "/today",
    label: "Today",
    short: "Today",
    icon: "home" as const,
  },
  {
    href: "/tomorrow",
    label: "Plan Tomorrow",
    short: "Plan",
    icon: "calendar" as const,
  },
  {
    href: "/together",
    label: "Together",
    short: "Us",
    icon: "heart" as const,
  },
  {
    href: "/rewards",
    label: "Rewards",
    short: "Rewards",
    icon: "gift" as const,
  },
  {
    href: "/money",
    label: "Money",
    short: "Money",
    icon: "money" as const,
    emonOnly: true as const,
  },
  {
    href: "/emon",
    label: "Admin",
    short: "Admin",
    icon: "admin" as const,
    emonOnly: true as const,
  },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

export type NavItem = (typeof NAV_ITEMS)[number];
