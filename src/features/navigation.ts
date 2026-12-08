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
];
