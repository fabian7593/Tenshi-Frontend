import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, LoadError, PageHeader } from "@/components/ui";
import { capabilityList } from "@/lib/capabilities";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadCapabilities } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { NotificationTable } from "./components/notification-table.generated";
import { TemplateEditor } from "./components/template-editor";
import {
  NotificationDetailPage as RecordPage,
  NotificationEditPage as RecordEditPage,
} from "./crud-pages.generated";
import { getNotification } from "./dal/notification.generated";
import { listNotices, listVersions } from "./dal/versions";
import { sampleTitle, withSample } from "./notice-rules";
import { NOTIFICATION_TABLE } from "./schemas.generated";
import { toTemplate, type TemplateView } from "./versions";

const LIST = "/platform/notification";
const ID = /^[\w-]{1,100}$/;

/** The active languages of the platform, the default one first (`GET /app/capabilities`). */
async function activeLanguages(): Promise<string[]> {
  return capabilityList(await loadCapabilities(), "notifications.languages");
}

/**
 * `/platform/notification`: the generated list, where a notice of the system shows its subject as a person reads it ("Your
 * Pro plan is active"), not the data it is made of (`{title}`).
 */
export async function NotificationPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage(LIST);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("notification");
  const state = parseTableState(await searchParams, NOTIFICATION_TABLE);
  const list = await listNotices(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(LIST)}
      />
      <NotificationTable
        rows={
          list.ok
            ? list.value.rows.map((row) => ({
                ...row,
                subject: withSample(row.subject ?? "", row.variables ?? []),
              }))
            : []
        }
        total={list.ok ? list.value.total : 0}
        state={state}
        error={!list.ok}
        can={{
          create: can(access.context, "notification.create"),
          update: can(access.context, "notification.update"),
        }}
      />
    </>
  );
}

/** The notification of a version with all its versions, or why it cannot be shown. */
async function readTemplate(
  session: Parameters<typeof getNotification>[0],
  id: string,
  languages: readonly string[],
): Promise<TemplateView | "missing" | "failed"> {
  if (!ID.test(id)) return "missing";
  const found = await getNotification(session, id);
  if (!found.ok)
    return found.error.kind === "http" && (found.error.status === 404 || found.error.status === 400)
      ? "missing"
      : "failed";
  const rows = await listVersions(session, found.value.code ?? "");
  return (rows.ok ? toTemplate(rows.value, languages) : null) ?? "failed";
}

/**
 * `/platform/notification/[id]/edit`: the editor with one tab per active language, open on the language of the person who
 * reads, or on the one of the translation in the address. With one active language, a notification somebody wrote keeps the generated form; a notice of the system
 * opens here all the same, because only three of its texts may change.
 */
export async function NotificationEditPage({ id }: { id: string }) {
  const access = await openPage(LIST);
  if (access === null || !can(access.context, "notification.update")) return <NoAccess />;
  const languages = await activeLanguages();
  const template = await readTemplate(access.session, id, languages);
  if (template === "missing") notFound();
  if (template === "failed") return <LoadError />;
  if (languages.length < 2 && !template.isNotice) return <RecordEditPage id={id} />;
  const [t, capabilities, locale] = await Promise.all([
    getTranslations("notification"),
    loadCapabilities(),
    getLocale(),
  ]);
  const title = sampleTitle(template, locale) ?? template.code;
  const fixed = template.versions.every((version) => version.notice?.editable === false);
  return (
    <>
      <PageHeader
        title={title}
        description={t(
          fixed
            ? "notice.fixedDescription"
            : template.isNotice
              ? "notice.description"
              : "versions.description",
        )}
        crumbs={await pageCrumbs(LIST, title)}
      />
      {template.isSystem ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{t("protected")}</Badge>
          {title === template.code ? null : (
            <span className="font-mono text-[13px] text-muted">{template.code}</span>
          )}
        </div>
      ) : null}
      <TemplateEditor
        id={id}
        template={template}
        languages={languages}
        types={capabilityList(capabilities, "notifications.types")}
        designs={capabilityList(capabilities, "notifications.email_templates")}
        can={{
          create: can(access.context, "notification.create"),
          delete: can(access.context, "notification.delete"),
        }}
      />
    </>
  );
}

/**
 * `/platform/notification/[id]`: who can edit goes straight to the editor when there is more than one language (one screen,
 * not two); who only reads sees the record.
 */
export async function NotificationDetailPage({ id }: { id: string }) {
  const access = await openPage(LIST);
  const edits = access !== null && can(access.context, "notification.update");
  return edits && (await activeLanguages()).length > 1 ? (
    <NotificationEditPage id={id} />
  ) : (
    <RecordPage id={id} />
  );
}
