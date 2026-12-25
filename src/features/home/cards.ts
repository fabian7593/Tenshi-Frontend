import { canManageBilling } from "@/features/billing/server";
import { filterNav, isEntryVisible, type NavEntry, type SessionContext } from "@/lib/session";
import { allNav } from "../navigation";

export type HomeArea = "app" | "platform";

/**
 * What the start page of an area offers, in this order: the pages people use every day. Each id is an entry of the menu
 * (`nav.ts`) and its sentence is `home.cards.<id>` (the dots written as `-`).
 */
export const HOME_CARDS: Record<HomeArea, readonly string[]> = {
  app: [
    "app.ai-chat",
    "org.customer-chat",
    "app.customer-chat",
    "app.reports",
    "app.ai-agents",
    "app.ai-sources",
    "app.schedules",
    "app.tasks",
    "org.clients",
    "org.members",
    "app.subscription",
    "app.credits",
  ],
  platform: [
    "platform.organizations",
    "platform.users",
    "platform.metrics",
    "platform.subscriptions",
    "platform.payments",
    "platform.plans",
    "platform.ai",
    "platform.email",
    "platform.audit",
    "platform.logs",
    "platform.jobs",
  ],
};

/** How many of the cards above a start page shows: the rest is in the menu. */
const MOST = 9;

/** What money is about is for who pays: everybody else has it in the menu. */
const FOR_WHO_PAYS: readonly string[] = ["app.subscription", "app.credits"];

/**
 * The cards of the start page of `area`: only pages this person can open. In the area of the app, the pages of the
 * modules of your project go first (they are the product) and need nothing here; in the platform, whoever sees few pages
 * gets them all.
 */
export function homeCards(
  area: HomeArea,
  context: SessionContext,
  entries: readonly NavEntry[] = allNav,
): NavEntry[] {
  const list = HOME_CARDS[area];
  const paid = canManageBilling(context);
  const listed = list
    .flatMap((id) => entries.filter((entry) => entry.id === id))
    .filter((entry) => isEntryVisible(entry, context))
    .filter((entry) => paid || !FOR_WHO_PAYS.includes(entry.id))
    // Any company may start having clients, from its page; the card is for who has them
    .filter((entry) => entry.id !== "org.clients" || context.organization?.kind === "agency");
  const menu = filterNav(entries, context).find((group) => group.area === area)?.entries ?? [];
  const others = menu.filter(
    (entry) =>
      entry.id !== `${area}.home` && !list.includes(entry.id) && !FOR_WHO_PAYS.includes(entry.id),
  );
  return area === "app"
    ? [...others, ...listed.slice(0, MOST)]
    : [...listed, ...others].slice(0, MOST);
}

/** The key of the sentence of a card: next-intl reads a dot as a level. */
export const cardKey = (id: string): string => id.replaceAll(".", "-");

/**
 * Where the sentence of a card is, the best place first: its own one, and then the description of the screen, which is the
 * one that a screen of your project has.
 */
export const sentenceKeys = (entry: Pick<NavEntry, "id" | "labelKey">): string[] => [
  `home.cards.${cardKey(entry.id)}`,
  ...(entry.labelKey.endsWith(".nav.title")
    ? [entry.labelKey.replace(/\.nav\.title$/, ".description")]
    : []),
];
