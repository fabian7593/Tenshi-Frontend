import { can, hasModule, type SessionContext } from "@/lib/session";

/** The AI works in a company (or in the account, where there are no companies): as its chat in the menu. */
const isPlace = (context: SessionContext): boolean =>
  hasModule(context, "ai") && (context.tenancy === "single" || context.organization !== null);

/** Asking is creating with the AI; searching is reading. The backend asks for the same permissions again. */
export const mayAsk = (context: SessionContext): boolean =>
  isPlace(context) && can(context, "ai.create");
export const maySearch = (context: SessionContext): boolean =>
  isPlace(context) && can(context, "ai.get_all");

/** A source is shown only to who may open it. */
export const mayReadSources = (context: SessionContext): boolean =>
  hasModule(context, "rag") && can(context, "rag.get_by_id");

/** Whether Ctrl+K has anything of the AI for this person. Without it the shell is drawn as always. */
export const hasAiSearch = (context: SessionContext): boolean =>
  mayAsk(context) || maySearch(context);
