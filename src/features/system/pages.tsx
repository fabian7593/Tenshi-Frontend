import { getTimeZone, getTranslations } from "next-intl/server";
import { InfoTip, InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadCache } from "./dal/cache";
import { listFlags } from "./dal/flags";
import { listLogs } from "./dal/logs";
import { CacheList } from "./components/cache-list";
import { FlagList } from "./components/flag-list";
import { LogsTable } from "./components/logs-table";
import { messagesSaidWith, sayLog } from "./log-words";
import { LOGS_TABLE, logsQuery } from "./schemas";

/** `/platform/logs`: what happened in the server, searched by date, level, text and person. */
export async function LogsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const href = "/platform/logs";
  const access = await openPage(href);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("system.logs");
  const state = parseTableState(await searchParams, LOGS_TABLE);
  const starts = messagesSaidWith(state.q, (words) => sayLog(words, t));
  const list = await listLogs(access.session, {
    ...logsQuery(toBackendQuery(state), await getTimeZone()),
    ...(starts.length === 0 ? {} : { starts: starts.join("\n") }),
  });
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(href)}
      />
      <LogsTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
      />
    </>
  );
}

/** `/platform/cache`: what the cache holds, in plain names, and "Clear" with a confirmation. */
export async function CachePage() {
  const href = "/platform/cache";
  const access = await openPage(href);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("system.cache");
  const cache = await loadCache(access.session);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(href)}
      />
      {cache.ok ? (
        <CacheList cache={cache.value} canClear={can(access.context, "cache.clear")} />
      ) : (
        <LoadError />
      )}
    </>
  );
}

/** `/platform/flags`: every feature flag, read only, described in words. */
export async function FlagsPage() {
  const href = "/platform/flags";
  const access = await openPage(href);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("system.flags");
  const flags = await listFlags(access.session);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(href)}
      />
      <div className="flex flex-col gap-4">
        <InlineAlert tone="info">
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {t("readOnly")}
            <InfoTip label={t("helpLabel", { name: t("title") })} help={t("readOnlyHelp")} />
          </span>
        </InlineAlert>
        {flags.ok ? <FlagList flags={flags.value} /> : <LoadError />}
      </div>
    </>
  );
}
