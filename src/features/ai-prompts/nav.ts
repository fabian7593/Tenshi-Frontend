import type { NavEntry } from "@/lib/session";

export const PROMPTS_HREF = "/platform/ai/prompts";
export const SEARCH_HREF = "/platform/ai/search";

/** The page of one prompt: its key is part of the address ("/platform/ai/prompts/support.reply"). */
export const promptHref = (key: string): string => `${PROMPTS_HREF}/${encodeURIComponent(key)}`;

/**
 * What the AI is told to do and the state of the search by meaning: two tabs of the AI of the platform. Both are of the
 * whole platform, never of a company: each one needs its module and the permission the backend asks for it.
 */
export const aiPromptsNav: NavEntry[] = [
  {
    id: "platform.ai-prompts",
    area: "platform",
    labelKey: "aiPrompts.nav.prompts",
    icon: "sparkles",
    href: PROMPTS_HREF,
    module: "prompts",
    requires: { anyOf: ["ai_prompt.get_all"] },
    order: 90,
    mobile: "more",
    parent: "platform.ai",
    // The models and the use are only for the super admin: who holds this permission still finds it in the menu
    group: "ai",
    alone: true,
  },
  {
    id: "platform.ai-search",
    area: "platform",
    labelKey: "aiPrompts.nav.search",
    icon: "cpu",
    href: SEARCH_HREF,
    module: "embeddings",
    requires: { anyOf: ["embeddings.read"] },
    order: 91,
    mobile: "more",
    parent: "platform.ai",
    // The models and the use are only for the super admin: who holds this permission still finds it in the menu
    group: "ai",
    alone: true,
  },
];
