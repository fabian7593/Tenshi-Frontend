import { getTranslations } from "next-intl/server";
import { TabNav } from "@/components/ui";
import type { SessionData } from "@/lib/session/payload";
import { RUNS_PAGE } from "./agents-rules";
import { listRuns } from "./dal/agents";

export const AGENTS_HREF = "/ai/agents";
export const RUNS_HREF = "/ai/runs";
export const TASKS_HREF = "/ai/tasks";

/**
 * The tabs of the section: the agents, the tasks (5c) and the runs, with how many runs wait for the person. A piece
 * the app has off ([pieces]) has no tab; one the plan does not include keeps its tab, which says so.
 */
export async function sectionTabs(
  waiting: number,
  pieces: Readonly<Record<string, string>> | null,
) {
  const t = await getTranslations("ai.agents.tabs");
  return (
    <TabNav
      label={t("label")}
      items={[
        ...(pieces?.agents === "off" ? [] : [{ href: AGENTS_HREF, label: t("agents") }]),
        ...(pieces?.tasks === "off" ? [] : [{ href: TASKS_HREF, label: t("tasks") }]),
        ...(pieces?.agents === "off"
          ? []
          : [
              {
                href: RUNS_HREF,
                label: t("runs"),
                ...(waiting > 0
                  ? { badge: { count: waiting, label: t("waiting", { count: waiting }) } }
                  : {}),
              },
            ]),
      ]}
    />
  );
}

/** How many runs wait for the person (for the badge of the tab); 0 when they cannot be read. */
export async function waitingCount(session: SessionData): Promise<number> {
  const runs = await listRuns(session, RUNS_PAGE);
  return runs.ok ? runs.value.rows.filter((run) => run.status === "paused").length : 0;
}
