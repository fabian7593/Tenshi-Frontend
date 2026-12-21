import { ClipboardList } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { maySchedule } from "@/features/schedules";
import { NotInPlan } from "./components/not-in-plan";
import { TaskBoard } from "./components/task-board";
import { getAiFeatures } from "./dal/ai";
import { getKnowledge } from "./dal/knowledge";
import { getTasks } from "./dal/tasks";
import { sectionTabs, TASKS_HREF, waitingCount } from "./section-tabs";
import { taskWriterOf } from "./tasks-writer";

/**
 * P19 · `/ai/tasks`: the tasks of the person (mine, of the company, of its agency and of the app), to use them, and to
 * write the ones they may. It exists with the module `ai`, its chat and the piece `tasks` (a plan may not include it).
 * "Use" goes to the chat with the task ready: nothing runs from here.
 */
export async function TasksPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(TASKS_HREF);
  if (access === null) return <NoAccess />;
  const session = access.session;
  const features = await getAiFeatures(session);
  if (features.ok && (features.value.pieces.tasks ?? "off") === "off") notFound();
  const inPlan = features.ok && features.value.pieces.tasks === "on";
  const [t, waiting, view, knowledge] = await Promise.all([
    getTranslations("ai.tasks"),
    waitingCount(session),
    inPlan ? getTasks(session) : Promise.resolve(null),
    getKnowledge(session),
  ]);
  const writer =
    view?.ok === true
      ? taskWriterOf(context, view.value, knowledge.ok ? knowledge.value : null)
      : null;
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        crumbs={await pageCrumbs(TASKS_HREF)}
      />
      {await sectionTabs(waiting, features.ok ? features.value.pieces : null)}
      {!features.ok || view?.ok === false ? (
        <LoadError />
      ) : view === null ? (
        <NotInPlan
          context={context}
          icon={ClipboardList}
          title={t("notInPlan.title")}
          description={t("notInPlan.description")}
        />
      ) : (
        <TaskBoard
          tasks={view.value.tasks}
          writer={writer}
          rights={{
            edit: can(context, "ai.update"),
            remove: can(context, "ai.delete"),
            schedule: maySchedule(context),
          }}
        />
      )}
    </>
  );
}
