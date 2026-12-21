import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { AiTools } from "./components/ai-tools";
import { CompanySwitch } from "./components/company-switch";
import { ConnectAi } from "./components/connect-ai";
import { getCompanySwitch, getConnect, getServers, getTokens } from "./dal/mcp";
import { AI_TOOLS_HREF, CONNECT_AI_HREF, ORG_CONNECT_AI_HREF } from "./nav";

/**
 * `/account/connect-ai`: the keys of the person for their own AI, in the company they work in now (the account frame
 * draws the title). Only with the module `mcp` (404 otherwise); the backend checks every call again.
 */
export async function ConnectAiPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "mcp")) notFound();
  const access = await openPage(CONNECT_AI_HREF);
  if (access === null) return <NoAccess />;
  const [connect, tokens] = await Promise.all([
    getConnect(access.session),
    getTokens(access.session),
  ]);
  if (!connect.ok || !tokens.ok) return <LoadError />;
  return (
    <ConnectAi
      view={connect.value}
      tokens={tokens.value}
      company={context.tenancy === "multi" ? (context.organization?.name ?? null) : null}
    />
  );
}

/**
 * `/org/connect-ai`: may the people of the company connect their own AI? Its owner and admins decide
 * (`mcp.organization`). It exists only with companies and the module `mcp`.
 */
export async function OrgConnectAiPage() {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !saas.companies || !hasModule(context, "mcp")) notFound();
  const access = await openPage(ORG_CONNECT_AI_HREF);
  if (access === null || context.organization === null) return <NoAccess />;
  const allowed = await getCompanySwitch(access.session);
  return (
    <OrgFrame href={ORG_CONNECT_AI_HREF} context={context}>
      {allowed.ok ? (
        <CompanySwitch
          allowed={allowed.value}
          company={context.organization.name}
          ownKeys={can(context, "mcp.connect")}
        />
      ) : (
        <LoadError />
      )}
    </OrgFrame>
  );
}

/** `/platform/ai-tools`: the external MCP servers the agents of the app may use (`mcp.manage`). */
export async function AiToolsPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "mcp")) notFound();
  const access = await openPage(AI_TOOLS_HREF);
  if (access === null) return <NoAccess />;
  const [t, servers] = await Promise.all([
    getTranslations("mcp.tools"),
    getServers(access.session),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        crumbs={await pageCrumbs(AI_TOOLS_HREF)}
      />
      {servers.ok ? <AiTools servers={servers.value} /> : <LoadError />}
    </>
  );
}
