import type { NavEntry } from "@/lib/session";
import {
  CUSTOMER_CHAT_MODULE,
  CUSTOMER_CHAT_ORG_HREF,
  CUSTOMER_CHAT_OWN_HREF,
  CUSTOMER_CHAT_PERMISSION,
} from "./rules";

/**
 * The chat for the customers of your customer (spec 130, 5.10). In a SaaS with companies it is a tab of the company page,
 * for who has `ai.customer_chat` (the owner and the admins). Without companies each account has its own chat, so the
 * entry is in the work area of the account: there is no company page there. The page and the backend check it again.
 */
export const customerChatNav: NavEntry[] = [
  {
    id: "org.customer-chat",
    area: "org",
    labelKey: "customerChat.nav",
    icon: "message",
    href: CUSTOMER_CHAT_ORG_HREF,
    module: CUSTOMER_CHAT_MODULE,
    requires: { anyOf: [CUSTOMER_CHAT_PERMISSION] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 52,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "app.customer-chat",
    area: "app",
    labelKey: "customerChat.nav",
    icon: "message",
    href: CUSTOMER_CHAT_OWN_HREF,
    module: CUSTOMER_CHAT_MODULE,
    visible: (context) => context.tenancy === "single",
    order: 15,
    mobile: "more",
  },
];
