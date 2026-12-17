import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { viewForTier } from "@/features/ai";
import { getKnowledge, getTasks } from "@/features/ai/server";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { readBoardPeriod } from "@/features/reports";
import { getDashboards } from "@/features/reports/server";
import { ScheduleBoard, type AskedSchedule } from "./components/schedule-board";
import type { Target } from "./components/schedule-dialog";
import type { Writer } from "./components/what-fields";
import { getSchedules } from "./dal/schedules";
import { SCHEDULES_HREF } from "./nav";
import { targetOf, type SchedulesView } from "./rules";

type Search = Readonly<Record<string, string | string[] | undefined>>;

/** The level a schedule works with when it says none. */
const LEVEL = "standard";

/**
 * What this person may schedule now: their tasks that work here, the dashboards they see, and whether they may write here
 * what they want done (it is kept as one of their tasks).
 */
async function offerOf(
  session: SessionData,
  context: SessionContext,
  view: SchedulesView,
): Promise<{ targets: Target[]; writer: Writer | null }> {
  const has = (kind: string) => view.kinds.some((item) => item.kind === kind);
  const writes = has("task") && can(context, "ai.create");
  const [tasks, boards, knowledge] = await Promise.all([
    has("task") ? getTasks(session) : null,
    has("dashboard") ? getDashboards(session) : null,
    writes ? getKnowledge(session) : null,
  ]);
  const targets: Target[] = [
    ...(tasks?.ok === true ? tasks.value.tasks : [])
      .filter((task) => task.unavailable === null)
      .map((task) => ({
        kind: "task" as const,
        id: task.id,
        title: task.title,
        fields: task.fields,
        mine: task.origin === "mine" ? task.text : null,
      })),
    ...(boards?.ok === true ? boards.value.dashboards : []).map((board) => ({
      kind: "dashboard" as const,
      id: board.id,
      title: board.title,
      fields: [],
      mine: null,
    })),
  ];
  const writer =
    writes && tasks?.ok === true
      ? {
          knowledge: knowledge?.ok === true ? viewForTier(knowledge.value, LEVEL) : null,
          maxText: tasks.value.limits.text,
        }
      : null;
  return { targets, writer };
}

/** `?new=task:write-email`, or a dashboard with the period it was being seen with. */
function askedOf(search: Search): AskedSchedule | null {
  const target = typeof search.new === "string" ? search.new : "";
  return targetOf(target) === null ? null : { target, period: readBoardPeriod(search) };
}

/** P23 · `/schedules`: the tasks and the dashboards that run by themselves, only the ones of this person. */
export async function SchedulesPage({ search }: { search: Search }) {
  const { context } = await requireContext();
  if (!hasModule(context, "schedules")) notFound();
  const access = await openPage(SCHEDULES_HREF);
  if (access === null) return <NoAccess />;
  const [t, view] = await Promise.all([getTranslations("schedules"), getSchedules(access.session)]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        crumbs={await pageCrumbs(SCHEDULES_HREF)}
      />
      {view.ok ? (
        <ScheduleBoard
          view={view.value}
          {...await offerOf(access.session, context, view.value)}
          credits={hasModule(context, "credits")}
          asked={askedOf(search)}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}
