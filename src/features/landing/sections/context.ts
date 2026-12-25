import type { LandingPlan } from "../plan";
import type { LandingTexts } from "../texts";

/** What every part of the page is drawn from. */
export interface SectionContext {
  plan: LandingPlan;
  texts: LandingTexts;
  /** The words of the main button. */
  actionLabel: string;
  locale: string;
  /** The name of the SaaS. */
  name: string;
}
