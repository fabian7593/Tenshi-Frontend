import { can, hasModule, type NavEntry, type SessionContext } from "@/lib/session";
import { MEMORY_HREF, MEMORY_PERMISSION } from "./memory-rules";

/** Who has a memory of their own to see: the module ai and the permission `ai.memory` (the tab of the account). */
export const canSeeMemory = (context: SessionContext): boolean =>
  hasModule(context, "ai") && can(context, MEMORY_PERMISSION);

/**
 * The menu entries of this feature (spec 130, phase 4): "What the AI remembers", a tab of the account. The backend says
 * 404 while the memory is off, and the page answers it.
 */
export const aiMemoryNav: NavEntry[] = [
  {
    id: "account.ai-memory",
    area: "account",
    labelKey: "aiMemory.nav.memory",
    icon: "brain",
    href: MEMORY_HREF,
    module: "ai",
    requires: { anyOf: [MEMORY_PERMISSION] },
    order: 55,
    mobile: "more",
    parent: "account.home",
  },
];
