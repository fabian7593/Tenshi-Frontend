/**
 * The switches of the tenancy that the mock shares between its files (`TENANCY.SUB_ACCOUNTS`, `SUB_ACCOUNT_BILLING` and
 * `ORG_BRANDING`), plus the plan limit of client workspaces. The capabilities, the context, the branding and the agency
 * routes all read them; `/__tenancy` changes them and `reset` puts them back.
 */
export type BrandingMode = "off" | "basic" | "white_label";
/** What the plan of a company includes: no brand feature, `branding`, or `branding` and `white_label`. */
export type PlanBrand = "none" | "basic" | "white_label";

export interface TenancyState {
  subAccounts: boolean;
  billing: "parent" | "each";
  branding: BrandingMode;
  /** A company may open the app at its own domain (`TENANCY.CUSTOM_DOMAINS`). */
  customDomains: boolean;
  /** The plan limit `client_workspaces` (`null`: no cap). */
  clientLimit: number | null;
  /** The plan level of the companies by id; a company not in the list has `defaultPlan`. */
  plan: Record<string, PlanBrand>;
  defaultPlan: PlanBrand;
  /** Uploads work (`404 uploads_off` when false). */
  uploads: boolean;
}

const start = (): TenancyState => ({
  subAccounts: false,
  billing: "parent",
  branding: "off",
  customDomains: false,
  clientLimit: 3,
  plan: {},
  defaultPlan: "white_label",
  uploads: true,
});

export const tenancyState: TenancyState = start();

export function resetTenancyState(): void {
  Object.assign(tenancyState, start());
}

export const planBrandOf = (organizationId: string | null): PlanBrand =>
  organizationId === null
    ? "none"
    : (tenancyState.plan[organizationId] ?? tenancyState.defaultPlan);

/** What applies to a company: the switch and its plan together (the table of the backend guide). */
export function levelOf(organizationId: string | null): "none" | "basic" | "white_label" {
  const plan = planBrandOf(organizationId);
  if (tenancyState.branding === "off") return "none";
  if (tenancyState.branding === "basic") return plan === "none" ? "none" : "basic";
  if (plan === "white_label") return "white_label";
  return plan === "basic" ? "basic" : "none";
}
