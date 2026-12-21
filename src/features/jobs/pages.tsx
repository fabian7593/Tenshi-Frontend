import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { buttonVariants, EmptyState, LoadError, PageHeader } from "@/components/ui";
import Link from "@/components/ui/link";
import { can, hasModule, landingPath } from "@/lib/session";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { AutoRefresh } from "./components/auto-refresh";
import { JobLine } from "./components/job-line";
import { Pager } from "./components/pager";
import { StateFilter } from "./components/state-filter";
import { TaskLine } from "./components/task-line";
import { listJobs, listMyTasks, PAGE_SIZE } from "./dal/jobs";
import { JOBS_HREF, TASKS_HREF } from "./nav";
import { filterOf, isActive, pageOf } from "./rules";

type Search = Readonly<Record<string, string | string[] | undefined>>;

const LIST =
  "m-0 flex list-none flex-col divide-y divide-border rounded-lg border border-border bg-surface p-0";

/** `/tasks`: what the person asked the app to do in the background (an import...), in words. Everyone has it. */
export async function MyTasksPage({ search }: { search: Search }) {
  const access = await openPage(TASKS_HREF);
  if (access === null) return <NoAccess />;
  if (!hasModule(access.context, "queue")) notFound();
  const t = await getTranslations("jobs.mine");
  const filter = filterOf(search.state);
  const page = pageOf(search.page);
  const list = await listMyTasks(access.session, filter, page);
  const header = (
    <PageHeader
      title={t("title")}
      description={t("description")}
      crumbs={await pageCrumbs(TASKS_HREF)}
    />
  );
  if (!list.ok)
    return (
      <>
        {header}
        <LoadError />
      </>
    );
  const { rows, total } = list.value;
  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <StateFilter href={TASKS_HREF} current={filter} />
        {rows.length === 0 ? (
          <EmptyState
            title={t(filter === "all" ? "emptyTitle" : "emptyFilteredTitle")}
            description={t("emptyBody")}
            action={
              <Link
                href={filter === "all" ? landingPath(access.context) : TASKS_HREF}
                className={buttonVariants({ variant: "secondary" })}
              >
                {t(filter === "all" ? "emptyAction" : "seeAll")}
              </Link>
            }
          />
        ) : (
          <ul className={LIST}>
            {rows.map((task) => (
              <TaskLine key={task.id} task={task} />
            ))}
          </ul>
        )}
        <Pager base={TASKS_HREF} filter={filter} page={page} pages={Math.ceil(total / PAGE_SIZE)} />
        <AutoRefresh active={isActive(rows.map((task) => task.state))} />
      </div>
    </>
  );
}

/** `/platform/jobs` (super admin): every task of the platform by state; Retry the failed ones, Cancel what did not start. */
export async function BackgroundTasksPage({ search }: { search: Search }) {
  const access = await openPage(JOBS_HREF);
  if (access === null) return <NoAccess />;
  if (!hasModule(access.context, "queue")) notFound();
  const t = await getTranslations("jobs.admin");
  const filter = filterOf(search.state);
  const page = pageOf(search.page);
  const list = await listJobs(access.session, filter, page);
  const header = (
    <PageHeader
      title={t("title")}
      description={t("description")}
      crumbs={await pageCrumbs(JOBS_HREF)}
    />
  );
  if (!list.ok)
    return (
      <>
        {header}
        <LoadError />
      </>
    );
  const { rows, total } = list.value;
  const mayChange = can(access.context, "job.update");
  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <StateFilter href={JOBS_HREF} current={filter} />
        {rows.length === 0 ? (
          <EmptyState
            title={t(filter === "all" ? "emptyTitle" : "emptyFilteredTitle")}
            description={t("emptyBody")}
            action={
              filter === "all" ? undefined : (
                <Link href={JOBS_HREF} className={buttonVariants({ variant: "secondary" })}>
                  {t("seeAll")}
                </Link>
              )
            }
          />
        ) : (
          <ul className={LIST}>
            {rows.map((job) => (
              <JobLine key={job.id} job={job} mayChange={mayChange} />
            ))}
          </ul>
        )}
        <Pager base={JOBS_HREF} filter={filter} page={page} pages={Math.ceil(total / PAGE_SIZE)} />
        <AutoRefresh active={isActive(rows.map((job) => job.state))} />
      </div>
    </>
  );
}
