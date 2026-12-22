import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import Link from "@/components/ui/link";
import { Bot } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  InlineAlert,
  LoadError,
  PageHeader,
} from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import {
  AGENT_NAME,
  CAP_LIMIT,
  CHAT_RUN,
  RUN_ID,
  RUNS_PAGE,
  titleOf,
  waitingFirst,
} from "./agents-rules";
import { AgentForm } from "./components/agent-form";
import { NotInPlan } from "./components/not-in-plan";
import { RunList } from "./components/run-list";
import { RunLive } from "./components/run-live";
import { getAiFeatures } from "./dal/ai";
import { getKnowledge } from "./dal/knowledge";
import { getAgentCatalog, getRun, listRuns } from "./dal/agents";
import { sectionWithoutAgents } from "./plan-rules";
import { AGENTS_HREF, RUNS_HREF, TASKS_HREF, sectionTabs, waitingCount } from "./section-tabs";

/**
 * Step 5, the agents (P10 to P13 of the approved sketch): the catalog (`/ai/agents`), the form of one agent
 * (`/ai/agents/<name>`), its run live (`/ai/runs/<id>`) and the runs of the person (`/ai/runs`), the ones that wait for
 * them first. The agents are a piece of the plan (`GET /ai/features`): without it the catalog says so; the runs already
 * made stay readable. The backend checks every call again.
 */

/** The agents are off in this platform: their section opens on its tasks, or it is not there. */
function withoutAgents(pieces: Readonly<Record<string, string>>): never {
  if (sectionWithoutAgents(pieces) === "tasks") redirect(TASKS_HREF);
  notFound();
}

/** Opens a page of the section: the module, the menu entry and whether the plan has the agents. */
async function openSection(href: string) {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(href);
  if (access === null) return null;
  const features = await getAiFeatures(access.session);
  if (!features.ok) return { access, context, pieces: null };
  if (features.value.pieces.agents === "off") withoutAgents(features.value.pieces);
  return { access, context, pieces: features.value.pieces };
}

/** P10 · `/ai/agents`: a card per agent with what it does, about how many credits, whether it asks, and "Use". */
export async function AgentsPage() {
  const opened = await openSection(AGENTS_HREF);
  if (opened === null) return <NoAccess />;
  const t = await getTranslations("ai.agents");
  const header = (
    <PageHeader
      title={t("title")}
      description={t("subtitle")}
      crumbs={await pageCrumbs(AGENTS_HREF)}
    />
  );
  if (opened.pieces === null)
    return (
      <>
        {header}
        <LoadError />
      </>
    );
  const session = opened.access.session;
  if (opened.pieces.agents === "not_in_plan") {
    return (
      <>
        {header}
        {await sectionTabs(await waitingCount(session), opened.pieces)}
        <NotInPlan
          context={opened.context}
          icon={Bot}
          title={t("notInPlan.title")}
          description={t("notInPlan.description")}
        />
      </>
    );
  }
  const [catalog, waiting] = await Promise.all([getAgentCatalog(session), waitingCount(session)]);
  return (
    <>
      {header}
      {await sectionTabs(waiting, opened.pieces)}
      {!catalog.ok ? (
        <LoadError />
      ) : catalog.value.agents.length === 0 ? (
        <EmptyState icon={Bot} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2" data-testid="ai-agents">
          {catalog.value.agents.map((agent) => (
            <li key={agent.name} className="flex">
              <Card className="flex w-full flex-col" data-testid={`ai-agent-${agent.name}`}>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <h2 className="m-0 text-base font-semibold">{agent.title}</h2>
                  <p className="m-0 flex-1 text-sm text-muted">{agent.description}</p>
                  {agent.unavailable === null ? null : (
                    <p className="m-0 text-sm" data-testid={`ai-agent-${agent.name}-unavailable`}>
                      {t(`unavailable.${agent.unavailable}`)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{t("about", { credits: agent.estimateCredits })}</Badge>
                    {agent.asksApproval ? <Badge tone="warning">{t("asksApproval")}</Badge> : null}
                    {agent.unavailable === null ? (
                      <Button asChild variant="primary" size="sm" className="ms-auto">
                        <Link
                          href={`${AGENTS_HREF}/${encodeURIComponent(agent.name)}`}
                          aria-label={t("useLabel", { title: agent.title })}
                        >
                          {t("use")}
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** P11 · `/ai/agents/<name>`: the form of the agent and the cap of this run; "Start" opens the run. */
export async function AgentStartPage({ name }: { name: string }) {
  if (!AGENT_NAME.test(name)) notFound();
  const opened = await openSection(AGENTS_HREF);
  if (opened === null) return <NoAccess />;
  if (opened.pieces === null) return <LoadError />;
  if (opened.pieces.agents !== "on") notFound();
  const session = opened.access.session;
  const [catalog, knowledge] = await Promise.all([getAgentCatalog(session), getKnowledge(session)]);
  if (!catalog.ok) return <LoadError />;
  const agent = catalog.value.agents.find((item) => item.name === name);
  if (agent === undefined) notFound();
  return (
    <>
      <PageHeader
        title={agent.title}
        description={agent.description}
        crumbs={await pageCrumbs(AGENTS_HREF, agent.title)}
      />
      {agent.unavailable === null ? (
        <AgentForm
          agent={agent}
          caps={catalog.value.maxCredits}
          knowledge={knowledge.ok ? knowledge.value : null}
        />
      ) : (
        <InlineAlert tone="info">
          {(await getTranslations("ai.agents"))(`unavailable.${agent.unavailable}`)}
        </InlineAlert>
      )}
    </>
  );
}

/** P13 · `/ai/runs`: the runs of the person, the ones that wait for them first; a failed one offers "Retry". */
export async function RunsPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(RUNS_HREF);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("ai.runs");
  const session = access.session;
  const [runs, catalog, features] = await Promise.all([
    listRuns(session, RUNS_PAGE),
    getAgentCatalog(session),
    getAiFeatures(session),
  ]);
  if (features.ok && features.value.pieces.agents === "off") withoutAgents(features.value.pieces);
  const rows = runs.ok ? waitingFirst(runs.value.rows) : [];
  const header = (
    <PageHeader
      title={t("title")}
      description={t("subtitle")}
      crumbs={await pageCrumbs(RUNS_HREF)}
    />
  );
  // The plan has no agents: the runs say the same as the agents, with the button that changes the plan
  if (features.ok && features.value.pieces.agents === "not_in_plan") {
    const agents = await getTranslations("ai.agents");
    return (
      <>
        {header}
        {await sectionTabs(0, features.value.pieces)}
        <NotInPlan
          context={context}
          icon={Bot}
          title={agents("notInPlan.title")}
          description={agents("notInPlan.description")}
        />
      </>
    );
  }
  return (
    <>
      {header}
      {await sectionTabs(
        rows.filter((run) => run.status === "paused").length,
        features.ok ? features.value.pieces : null,
      )}
      {!runs.ok ? (
        <LoadError />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Bot}
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            <Button asChild variant="secondary">
              <Link href={AGENTS_HREF}>{t("empty.action")}</Link>
            </Button>
          }
        />
      ) : (
        <RunList
          rows={rows}
          agents={catalog.ok ? catalog.value.agents : []}
          canRetry={can(context, "ai.update")}
        />
      )}
    </>
  );
}

/** P12 · `/ai/runs/<id>`: one run live, its steps with their credits, and what it waits for. */
export async function RunPage({ id }: { id: string }) {
  if (!RUN_ID.test(id)) notFound();
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(RUNS_HREF);
  if (access === null) return <NoAccess />;
  const session = access.session;
  const [run, catalog, knowledge] = await Promise.all([
    getRun(session, id),
    getAgentCatalog(session),
    getKnowledge(session),
  ]);
  if (!run.ok) {
    if (run.error.kind === "http" && run.error.status === 404) notFound();
    return <LoadError />;
  }
  const agents = catalog.ok ? catalog.value.agents : [];
  const t = await getTranslations("ai.runs");
  const fromChat = run.value.name === CHAT_RUN;
  const title = fromChat ? t("fromChat") : (titleOf(run.value.name, agents) ?? t("gone"));
  return (
    <>
      <PageHeader
        title={title}
        crumbs={await pageCrumbs(RUNS_HREF, title)}
        {...(fromChat && run.value.conversationId !== null
          ? {
              actions: (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/ai/chat/${encodeURIComponent(run.value.conversationId)}`}>
                    {t("openChat")}
                  </Link>
                </Button>
              ),
            }
          : {})}
      />
      <RunLive
        initial={run.value}
        maxCredits={catalog.ok ? catalog.value.maxCredits.max : CAP_LIMIT}
        webSource={knowledge.ok ? knowledge.value.webSource : "web"}
        canDecide={can(context, "ai.update")}
      />
    </>
  );
}
