import { can, hasModule, type SessionContext } from "@/lib/session";

/** What a person may do with the prompts: write (a prompt, a version), change a draft, and decide which version answers. */
export interface PromptRights {
  create: boolean;
  edit: boolean;
  publish: boolean;
}

export const PROMPT_PERMISSIONS = {
  list: "ai_prompt.get_all",
  read: "ai_prompt.get_by_id",
  create: "ai_prompt.create",
  edit: "ai_prompt.update",
  publish: "prompts.publish",
} as const;

export const mayPrompts = (
  context: SessionContext,
  right: keyof typeof PROMPT_PERMISSIONS,
): boolean => hasModule(context, "prompts") && can(context, PROMPT_PERMISSIONS[right]);

export const promptRights = (context: SessionContext): PromptRights => ({
  create: mayPrompts(context, "create"),
  edit: mayPrompts(context, "edit"),
  publish: mayPrompts(context, "publish"),
});

/** Who reads the state of the search, and who may build its index again. */
export const mayReadSearch = (context: SessionContext): boolean =>
  hasModule(context, "embeddings") && can(context, "embeddings.read");
export const mayRebuildSearch = (context: SessionContext): boolean =>
  hasModule(context, "embeddings") && can(context, "embeddings.reindex");
