import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { DescriptionList, InfoTip, LoadError, PageHeader, StatCard } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import { canOpen, hasModule } from "@/lib/session";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { allNav } from "@/features/navigation";
import { loadStorage, type StorageView } from "./dal/storage";
import { FILES_HREF } from "./nav";

const MB = 1024 * 1024;

/** A block of the page: its title with an (i) that says what it is. */
async function Section({
  id,
  children,
}: {
  id: "owners" | "limits" | "plans";
  children: React.ReactNode;
}) {
  const t = await getTranslations("uploads.files");
  return (
    <section aria-labelledby={`files-${id}`} className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <h2 id={`files-${id}`} className="text-base font-semibold">
          {t(`${id}.title`)}
        </h2>
        <InfoTip label={t(`${id}.title`)} help={t(`${id}.help`)} />
      </div>
      {children}
    </section>
  );
}

const PLANS_HREF = "/platform/plans";

async function StorageBody({
  view,
  multi,
  plansHref,
}: {
  view: StorageView;
  multi: boolean;
  /** The page of the plans, for who may open it. */
  plansHref: string | null;
}) {
  const t = await getTranslations("uploads.files");
  const locale = await getLocale();
  const format = await getFormatter();
  const size = (bytes: number) => formatBytes(bytes, locale);
  const limits = view.limits;
  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label={t("used")}
          value={size(view.used_bytes)}
          caption={t("usedCaption", {
            where: t(`provider.${view.provider === "s3" ? "s3" : "local"}`),
          })}
        />
        <StatCard label={t("files")} value={format.number(view.files)} />
        <StatCard
          label={t("inProgress")}
          value={format.number(view.in_progress.count)}
          caption={t("inProgressCaption", { size: size(view.in_progress.bytes) })}
        />
      </div>
      <Section id="owners">
        {view.top_owners.length === 0 ? (
          <p className="text-sm text-muted">{t("owners.empty")}</p>
        ) : (
          <ol className="m-0 flex list-none flex-col divide-y divide-border rounded-lg border border-border p-0">
            {view.top_owners.map((owner) => (
              <li
                key={owner.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
              >
                <span className="truncate">
                  {owner.name ?? t(multi ? "owners.noCompanyName" : "owners.noPersonName")}
                </span>
                <span className="shrink-0 tabular-nums text-muted">
                  {t("owners.usage", { size: size(owner.used_bytes), files: owner.files })}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section id="limits">
        <DescriptionList
          items={[
            { label: t("limits.largest"), value: size(limits.default_max_file_mb * MB) },
            {
              label: t("limits.unfinished"),
              value: t("limits.hours", { hours: limits.expiration_hours }),
            },
          ]}
        />
        <details className="text-sm">
          <summary className="cursor-pointer py-1 text-[13px] font-medium text-muted">
            {t("limits.more")}
          </summary>
          <DescriptionList
            className="mt-2"
            items={[
              { label: t("limits.parts"), value: size(limits.chunk_size_mb * MB) },
              {
                label: t("limits.inParts"),
                value: t("limits.fromSize", { size: size(limits.resumable_threshold_mb * MB) }),
              },
              { label: t("limits.previewRows"), value: format.number(limits.import_preview_rows) },
              { label: t("limits.errorsKept"), value: format.number(limits.import_max_errors) },
            ]}
          />
        </details>
        <p className="text-[13px] text-muted">{t("limits.where")}</p>
      </Section>
      {view.plans.length === 0 ? null : (
        <Section id="plans">
          <DescriptionList
            items={view.plans.map((plan) => ({
              label: plan.name,
              value:
                plan.max_file_mb === null
                  ? t("plans.default", { size: size(limits.default_max_file_mb * MB) })
                  : size(plan.max_file_mb * MB),
            }))}
          />
          {plansHref === null ? null : (
            <Link
              href={plansHref}
              className="self-start text-sm font-semibold text-accent underline-offset-2 hover:underline"
            >
              {t("plans.change")}
            </Link>
          )}
        </Section>
      )}
    </div>
  );
}

/** `/platform/files` (super admin): how much space the files use, who uses the most, and the limits of the files. */
export async function FilesPage() {
  const access = await openPage(FILES_HREF);
  if (access === null) return <NoAccess />;
  if (!hasModule(access.context, "uploads")) notFound();
  const t = await getTranslations("uploads.files");
  const view = await loadStorage(access.session);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(FILES_HREF)}
      />
      {view.ok ? (
        <StorageBody
          view={view.value}
          multi={access.context.tenancy === "multi"}
          plansHref={canOpen(allNav, access.context, PLANS_HREF) ? PLANS_HREF : null}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}
