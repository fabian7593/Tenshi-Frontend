import { LayoutDashboard } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { EmptyState, LoadError, PageHeader } from "@/components/ui";
import { errorViewOf } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { maySchedule } from "@/features/schedules";
import type { BoardAnswers } from "./components/board-grid";
import { BoardList } from "./components/board-list";
import { BoardScreen } from "./components/board-screen";
import { getCatalog, getDashboard, getDashboards, getResults } from "./dal/reports";
import { REPORTS_HREF } from "./nav";
import { DASHBOARD_ID, readBoardPeriod, type BoardPeriod, type DashboardView } from "./rules";

/** Who opens a page of the reports: 404 without the module, null without the permission. */
async function openReports() {
  const { context } = await requireContext();
  if (!hasModule(context, "reports")) notFound();
  return openPage(REPORTS_HREF);
}

/** P21 · `/reports`: the dashboards of this person, of their company and of the app. */
export async function DashboardsPage() {
  const access = await openReports();
  if (access === null) return <NoAccess />;
  const [t, list, catalog] = await Promise.all([
    getTranslations("reports.boards"),
    getDashboards(access.session),
    getCatalog(access.session),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        crumbs={await pageCrumbs(REPORTS_HREF)}
      />
      {!list.ok || !catalog.ok ? (
        <LoadError />
      ) : catalog.value.datasets.length === 0 ? (
        <EmptyState
          icon={LayoutDashboard}
          title={t("noData.title")}
          description={t("noData.description")}
        />
      ) : (
        <BoardList list={list.value} canSchedule={maySchedule(access.context)} />
      )}
    </>
  );
}

/** The answers of the charts. It never rejects: a failure is an answer the page writes. */
async function answersOf(
  session: SessionData,
  board: DashboardView,
  period: BoardPeriod | null,
): Promise<BoardAnswers> {
  const result = await getResults(session, board.widgets, period);
  return result.ok
    ? { ok: true, answers: result.value, at: new Date().toISOString() }
    : { ok: false, view: errorViewOf(result.error) };
}

/** P22 · `/reports/<id>`: one dashboard. The page comes at once, and its charts when their answers are ready. */
export async function DashboardPage({
  id,
  search,
}: {
  id: string;
  search: Readonly<Record<string, string | string[] | undefined>>;
}) {
  if (!DASHBOARD_ID.test(id)) notFound();
  const access = await openReports();
  if (access === null) return <NoAccess />;
  const session = access.session;
  const [board, catalog, list] = await Promise.all([
    getDashboard(session, id),
    getCatalog(session),
    getDashboards(session),
  ]);
  if (!board.ok) {
    if (board.error.kind === "http" && board.error.status === 404) notFound();
    return <LoadError />;
  }
  if (!catalog.ok || !list.ok) return <LoadError />;
  const period = readBoardPeriod(search);
  const { canManage, canShare, roles } = list.value;
  return (
    <BoardScreen
      key={board.value.id}
      board={board.value}
      catalog={catalog.value}
      writer={{ canManage, canShare, roles }}
      crumbs={await pageCrumbs(REPORTS_HREF, board.value.title)}
      period={period}
      credits={hasModule(access.context, "credits")}
      canSchedule={maySchedule(access.context)}
      answers={answersOf(session, board.value, period)}
    />
  );
}
