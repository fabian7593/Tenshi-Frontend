import { can, hasModule, type SessionContext } from "@/lib/session";

/** Filling a form with the AI is asking it; which forms, the backend says (`GET /ai/forms`). */
export const mayComplete = (context: SessionContext): boolean =>
  hasModule(context, "ai") && can(context, "ai.create") && can(context, "ai.get_all");
