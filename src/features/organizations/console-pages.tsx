import { AlertTriangle } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import {
  Card,
  CardContent,
  DescriptionList,
  InlineAlert,
  LoadError,
  PageHeader,
  type DescriptionItem,
} from "@/components/ui";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadSaas, requireContext } from "@/features/auth/server";
import { CompanyPlanSection } from "@/features/billing/server";
import { CreditsAdjustSection } from "@/features/credits";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import {
  closeCompanyByIdAction,
  reactivateCompanyAction,
  renameCompanyByIdAction,
  startSupportAction,
  suspendCompanyAction,
  undoCloseByIdAction,
} from "./actions/console";
import {
  CompaniesTable,
  CompanyKind,
  CompanyStatusBadges,
  OwnerCell,
} from "./components/companies-table";
import { CompanyActionBar } from "./components/company-actions";
import { ClosePanel } from "./components/close-panel";
import { ConsoleMembersTable } from "./components/console-members-table";
import {
  COMPANIES_TABLE,
  COMPANY_ID,
  CONSOLE_MEMBERS_TABLE,
  companyActions,
  daysUntil,
} from "./console-rules";
import { previewClose } from "./dal/company";
import { getCompany, listCompanies } from "./dal/console";
import { listConsoleMembers } from "./dal/console-members";

const HREF = "/platform/organizations";

/**
 * The console exists only where there are companies (`multi` mode and a shape with companies): anywhere else the pages
 * answer 404, as the rest of the company screens do. Then the menu rule decides who may open it.
 */
async function openConsolePage() {
  const { context } = await requireContext();
  const saas = await loadSaas();
  if (context.tenancy !== "multi" || !saas.companies) notFound();
  return { access: await openPage(HREF), saas };
}

/**
 * `/platform/organizations`: every company of the platform with its owner and kind, a search by name or owner email, and
 * filters by status and kind.
 */
export async function CompaniesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { access } = await openConsolePage();
  if (access === null) return <NoAccess />;
  const [t, state] = await Promise.all([
    getTranslations("organizations.console"),
    searchParams.then((params) => parseTableState(params, COMPANIES_TABLE)),
  ]);
  const list = await listCompanies(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <CompaniesTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
      />
    </>
  );
}

/**
 * `/platform/organizations/[id]`: one company on a full page: its state and numbers, and one button for each thing the
 * person may do with it (enter as support, rename, suspend or reactivate), then the closing, apart and in red. There is
 * no button to delete a company and none to add people to it.
 */
export async function CompanyDetailPage({
  id,
  searchParams,
}: {
  id: string;
  /** The state of the members table (search, state filter, page). */
  searchParams?: Promise<SearchParams>;
}) {
  const { access, saas } = await openConsolePage();
  if (access === null) return <NoAccess />;
  if (!COMPANY_ID.test(id)) notFound();
  const { session, context } = access;
  const found = await getCompany(session, id);
  if (!found.ok) {
    if (found.error.kind === "http" && [400, 404].includes(found.error.status)) notFound();
    return <LoadError />;
  }
  const company = found.value;
  const memberState = parseTableState((await searchParams) ?? {}, CONSOLE_MEMBERS_TABLE);
  const [t, format, members] = await Promise.all([
    getTranslations("organizations.console"),
    getFormatter(),
    listConsoleMembers(session, company.id, toBackendQuery(memberState)),
  ]);
  const actions = companyActions({
    status: company.status,
    has: (permission) => can(context, permission),
    supportAccess: saas.supportAccess,
  });
  const preview = actions.close ? await previewClose(session, company.id) : null;
  const date = (iso: string): string => format.dateTime(new Date(iso), { dateStyle: "long" });
  const items: DescriptionItem[] = [
    { label: t("detail.status"), value: <CompanyStatusBadges company={company} /> },
    {
      label: t("detail.plan"),
      value: company.planName ?? t("noPlan"),
    },
    {
      label: t("detail.subscription"),
      value:
        company.subscriptionStatus === null
          ? company.coveredBy === null
            ? t("detail.noSubscription")
            : t("covered", { agency: company.coveredBy })
          : t.has(`subscription.${company.subscriptionStatus}`)
            ? t(`subscription.${company.subscriptionStatus}`)
            : company.subscriptionStatus,
    },
    { label: t("detail.owner"), value: <OwnerCell company={company} /> },
    { label: t("detail.kind"), value: <CompanyKind company={company} /> },
    { label: t("detail.members"), value: company.members },
    { label: t("detail.created"), value: date(company.createdDate) },
  ];
  return (
    <>
      <PageHeader
        title={company.name}
        description={t("detail.description")}
        crumbs={await pageCrumbs(HREF, company.name)}
        actions={
          <CompanyActionBar
            name={company.name}
            actions={actions}
            supportMode={saas.supportAccess === "write" ? "write" : "read"}
            supportMinutes={saas.supportMinutes}
            handlers={{
              rename: renameCompanyByIdAction.bind(null, company.id),
              suspend: suspendCompanyAction.bind(null, company.id),
              reactivate: reactivateCompanyAction.bind(null, company.id),
              support: startSupportAction.bind(null, company.id),
            }}
          />
        }
      />
      <div className="flex max-w-3xl flex-col gap-5">
        {company.status === "suspended" ? (
          <InlineAlert tone="warning">
            <span data-testid="suspended-alert">
              <b>
                {company.suspendedAt === null
                  ? t("detail.suspended")
                  : t("detail.suspendedOn", { date: date(company.suspendedAt) })}
              </b>
              {company.suspendedReason === null
                ? null
                : ` ${t("detail.suspendedReason", { reason: company.suspendedReason })}`}
            </span>
          </InlineAlert>
        ) : null}
        <Card>
          <CardContent>
            <DescriptionList items={items} />
          </CardContent>
        </Card>
        {/* Not a landmark of its own: the table inside is already the region named "Members" */}
        <div className="flex flex-col gap-3" data-testid="console-members">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 font-display text-lg font-semibold">{t("members.title")}</h2>
            <p className="m-0 text-sm text-muted">{t("members.description")}</p>
          </div>
          <ConsoleMembersTable
            rows={members.ok ? members.value.rows : []}
            total={members.ok ? members.value.total : 0}
            state={memberState}
            error={!members.ok}
          />
        </div>
        <CompanyPlanSection
          session={session}
          context={context}
          company={{ id: company.id, name: company.name, coveredBy: company.coveredBy }}
        />
        <CreditsAdjustSection
          session={session}
          context={context}
          ownerType="organization"
          ownerId={company.id}
        />
        {actions.close ? (
          <section
            aria-labelledby="console-danger"
            className="mt-4 flex flex-col gap-3 border-t border-border pt-8"
            data-testid="danger-section"
          >
            <h2
              id="console-danger"
              className="m-0 flex items-center gap-2 font-display text-lg font-semibold text-danger"
            >
              <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
              {t("detail.closing")}
            </h2>
            <ClosePanel
              companyName={company.name}
              preview={preview !== null && preview.ok ? preview.value : null}
              previewFailed={preview !== null && !preview.ok}
              daysLeft={daysUntil(preview !== null && preview.ok ? preview.value.closesAt : null)}
              actions={{
                close: closeCompanyByIdAction.bind(null, company.id),
                undo: undoCloseByIdAction.bind(null, company.id),
              }}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}
