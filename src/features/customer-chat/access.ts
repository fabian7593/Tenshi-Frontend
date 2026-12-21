import { can, hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";
import {
  CUSTOMER_CHAT_MODULE,
  CUSTOMER_CHAT_ORG_HREF,
  CUSTOMER_CHAT_OWN_HREF,
  CUSTOMER_CHAT_PERMISSION,
} from "./rules";

/**
 * Whether this person sets up the chat for the customers here: the module is on and, in a company, their role has
 * `ai.customer_chat`; without companies each account has its own chat.
 */
export const mayManageChat = (context: SessionContext): boolean =>
  hasModule(context, CUSTOMER_CHAT_MODULE) &&
  (context.tenancy === "single" ||
    (context.organization !== null && can(context, CUSTOMER_CHAT_PERMISSION)));

/** The page of the chat for this person: the tab of the company, or the page of the account. */
export const chatHrefOf = (context: SessionContext): string =>
  context.tenancy === "multi" ? CUSTOMER_CHAT_ORG_HREF : CUSTOMER_CHAT_OWN_HREF;
