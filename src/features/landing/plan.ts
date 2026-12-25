import type { Capabilities } from "@/lib/capabilities";
import {
  asksForContact,
  heroOf,
  type LandingConfig,
  type LandingHero,
  type LandingSection,
  type LandingType,
} from "@/lib/frontend-config/landing";
import { sectionsWithWords, type LandingTexts } from "./texts";

/**
 * What the page shows, decided in one place from the configuration, the words and what the SaaS has turned on
 * (specs/150-landing.md, section 3). Pure module.
 */

/** How the lists, the titles and the end of the page are drawn. One per kind, so the four never look like one page. */
export type LandingLook = "bright" | "sheet" | "notes" | "poster";
const LOOK_OF: Readonly<Record<LandingType, LandingLook>> = {
  "self-service": "bright",
  demo: "sheet",
  ai: "notes",
  waitlist: "poster",
};

export interface Offered {
  /** The module of the contacts is on: a form has somewhere to go. */
  leads: boolean;
  registration: boolean;
  /** There are public plans to show. */
  plans: boolean;
}

/**
 * Whether a form has somewhere to go. A backend that does not answer now says nothing about it, and then the configuration
 * decides, as everywhere (`loadCapabilities`): the form stays, and if it cannot be sent it says so and keeps what was typed.
 */
export const takesLeads = (capabilities: Capabilities | null): boolean =>
  capabilities === null || capabilities.leads === true;

/** Where the main button goes. */
export type MainAction = "demo" | "waitlist" | "register" | "signIn";
/** The id of the form in the page. */
export const FORM_ID = "contact";

export interface LandingPlan {
  look: LandingLook;
  hero: LandingHero;
  sections: readonly LandingSection[];
  action: MainAction;
  /** It is the action of this kind of landing, not the one that takes its place when something is off. */
  isUsualAction: boolean;
  /** The form is inside the opening, not in a section of its own. */
  formInHero: boolean;
  /** A second "Sign in" makes sense: the main button is not already that. */
  offersSignIn: boolean;
}

const usualAction = (type: LandingType): MainAction =>
  type === "demo" || type === "waitlist" ? type : "register";

function actionOf(type: LandingType, offered: Offered): MainAction {
  if (asksForContact(type) && offered.leads) return usualAction(type);
  return offered.registration ? "register" : "signIn";
}

export function planLanding(
  landing: LandingConfig,
  texts: LandingTexts,
  offered: Offered,
): LandingPlan {
  const action = actionOf(landing.TYPE, offered);
  const asks = action === "demo" || action === "waitlist";
  const hero = heroOf(landing);
  const formInHero = hero === "poster" && asks;
  const sections = sectionsWithWords(landing, texts).filter((name) => {
    if (name === "plans") return offered.plans;
    // One form in a page: the opening may have it already
    if (name === "form") return asks && !formInHero;
    return true;
  });
  return {
    look: LOOK_OF[landing.TYPE],
    hero,
    sections,
    action,
    isUsualAction: action === usualAction(landing.TYPE),
    formInHero,
    offersSignIn: action !== "signIn",
  };
}

export const hrefOf = (action: MainAction): string =>
  action === "register" ? "/register" : action === "signIn" ? "/sign-in" : `#${FORM_ID}`;

/** The sections with a place in the menu, by how much a visitor looks for them. */
const IN_MENU = [
  "steps",
  "plans",
  "questions",
  "benefits",
  "security",
  "audience",
  "example",
] as const;
export type MenuSection = (typeof IN_MENU)[number];

/** Up to three links for the menu, in the order of the page. */
export function menuOf(sections: readonly LandingSection[]): MenuSection[] {
  const chosen = IN_MENU.filter((name) => sections.includes(name)).slice(0, 3);
  return sections.filter((name): name is MenuSection =>
    (chosen as readonly LandingSection[]).includes(name),
  );
}
