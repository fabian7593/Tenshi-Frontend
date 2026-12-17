"use server";

import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { getExams, startExam } from "../dal/exams";
import { PROFILE_NAME, type ExamsView } from "../exams-rules";

/** What the page of the models gets: every model as it is now, or why not. */
export type ExamsState = { ok: true; exams: ExamsView } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };

/** Who sees the exams: the super admin, where the module `ai` is on (the backend decides again). */
async function platformAdmin() {
  const access = await requireContext();
  return hasModule(access.context, "ai") && access.context.role.systemKey === "super_admin"
    ? access
    : null;
}

/** The models and their exams as they are now (the page asks again while one is being examined). */
export async function readExamsAction(): Promise<ExamsState> {
  const access = await platformAdmin();
  if (access === null) return { view: FORBIDDEN };
  const result = await getExams(access.session);
  return result.ok ? { ok: true, exams: result.value } : { view: errorViewOf(result.error) };
}

/** Gives the exam again to the model of [profile]. */
export async function startExamAction(profile: unknown): Promise<ExamsState> {
  const access = await platformAdmin();
  if (access === null) return { view: FORBIDDEN };
  if (typeof profile !== "string" || !PROFILE_NAME.test(profile)) {
    return { view: { kind: "refused" } };
  }
  const started = await startExam(access.session, profile);
  return started.ok ? readExamsAction() : { view: errorViewOf(started.error) };
}
