import { accountNav } from "./account/nav";
import { auditNav } from "./audit/nav";
import { homeNav } from "./home/nav";
import { rolesNav } from "./roles/nav";
import { usersNav } from "./users/nav";
import { notificationNav } from "./notification/nav";
import { organizationsNav } from "./organizations/nav";
import { billingNav } from "./billing/nav";
import { creditsNav } from "./credits/nav";
import { metricsNav } from "./metrics/nav";
import { aiNav } from "./ai/nav";
import { aiUsageNav } from "./ai-usage/nav";
import { aiPromptsNav } from "./ai-prompts/nav";
import { brandingNav } from "./branding/nav";
import { agencyNav } from "./agency/nav";
import { reportsNav } from "./reports/nav";
import { schedulesNav } from "./schedules/nav";

/** Menu entries of every feature. The generator appends the entries of the modules here (phase 1c). */
export const allNav = [
  ...homeNav,
  ...usersNav,
  ...rolesNav,
  ...auditNav,
  ...accountNav,
  ...notificationNav,
  ...organizationsNav,
  ...billingNav,
  ...creditsNav,
  ...metricsNav,
  ...brandingNav,
  ...reportsNav,
  ...aiNav,
  ...aiUsageNav,
  ...aiPromptsNav,
  ...schedulesNav,
  ...agencyNav,
];
