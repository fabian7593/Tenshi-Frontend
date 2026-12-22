import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { LoadError, PageHeader } from "@/components/ui";
import { capabilityList } from "@/lib/capabilities";
import { can } from "@/lib/session";
import { parseTableState, type SearchParams } from "@/lib/table";
import { aiOfferOf } from "@/features/ai-complete/server";
import { loadCapabilities } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { TEMPLATE_FORM } from "./ai-template";
import { NoticeReader } from "./components/notice-reader";
import { NoticesTable } from "./components/notices-table";
import { TechnicalName } from "./components/technical-name";
import { TemplateCreator } from "./components/template-creator";
import { TemplateEditor } from "./components/template-editor";
import { getNotification } from "./dal/notification.generated";
import { listAllVersions, listVersions } from "./dal/versions";
import { groupNotices, NOTICE_TABLE, pageOfNotices, typesOf } from "./notice-list";
import { titleOf } from "./notice-rules";
import { openingLanguage, toTemplate, type TemplateView } from "./versions";

const LIST = "/platform/notification";
const ID = /^[\w-]{1,100}$/;

/** The active languages of the platform, the default one first (`GET /app/capabilities`). */
async function activeLanguages(): Promise<string[]> {
  return capabilityList(await loadCapabilities(), "notifications.languages");
}

/**
 * `/platform/notification`: one row per notification, in the language of the person, with the subject as it is read ("Your
 * Pro plan is active"), not the data it is made of (`{title}`).
 */
export async function NotificationPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage(LIST);
  if (access === null) return <NoAccess />;
  const [t, locale, [main = "en"], params, versions] = await Promise.all([
    getTranslations("notification"),
    getLocale(),
    activeLanguages(),
    searchParams,
    listAllVersions(access.session),
  ]);
  const state = parseTableState(params, NOTICE_TABLE);
  const all = versions.ok ? groupNotices(versions.value, locale, main) : [];
  const { rows, total } = pageOfNotices(all, state, locale);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(LIST)}
      />
      <NoticesTable
        rows={rows}
        types={typesOf(all)}
        total={total}
        state={state}
        error={!versions.ok}
        canCreate={can(access.context, "notification.create")}
      />
    </>
  );
}

/** `/platform/notification/new`: one form for every active language, and "Complete with AI" where the platform has it. */
export async function NotificationNewPage() {
  const access = await openPage(LIST);
  if (access === null || !can(access.context, "notification.create")) return <NoAccess />;
  const [[main, ...others], offer] = await Promise.all([
    activeLanguages(),
    aiOfferOf(access.session, access.context, TEMPLATE_FORM),
  ]);
  if (main === undefined) return <LoadError />;
  const [t, capabilities] = await Promise.all([
    getTranslations("notification"),
    loadCapabilities(),
  ]);
  return (
    <>
      <PageHeader
        title={t("new")}
        description={t(others.length === 0 ? "newDescription" : "versions.newDescription")}
        crumbs={await pageCrumbs(LIST, t("new"))}
      />
      <TemplateCreator
        languages={[main, ...others]}
        types={capabilityList(capabilities, "notifications.types")}
        designs={capabilityList(capabilities, "notifications.email_templates")}
        offer={offer}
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
 * reads, or on the one of the translation in the address. "Complete with AI" is for the notifications somebody wrote: of a
 * notice of the system only three texts may change.
 */
export async function NotificationEditPage({ id }: { id: string }) {
  const access = await openPage(LIST);
  if (access === null || !can(access.context, "notification.update")) return <NoAccess />;
  const languages = await activeLanguages();
  const template = await readTemplate(access.session, id, languages);
  if (template === "missing") notFound();
  if (template === "failed") return <LoadError />;
  const offer = template.isNotice
    ? null
    : await aiOfferOf(access.session, access.context, TEMPLATE_FORM);
  const [t, capabilities, locale] = await Promise.all([
    getTranslations("notification"),
    loadCapabilities(),
    getLocale(),
  ]);
  const title = titleOf(template, locale);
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
              : languages.length < 2
                ? "versions.oneDescription"
                : "versions.description",
        )}
        crumbs={await pageCrumbs(LIST, title)}
      />
      <TemplateEditor
        id={id}
        template={template}
        languages={languages}
        types={capabilityList(capabilities, "notifications.types")}
        designs={capabilityList(capabilities, "notifications.email_templates")}
        offer={offer}
        can={{
          create: can(access.context, "notification.create"),
          delete: can(access.context, "notification.delete"),
        }}
      />
      <TechnicalName code={template.code} />
    </>
  );
}

/**
 * `/platform/notification/[id]`: who can edit gets the editor (one screen, not two); who only reads, what the notification
 * says in their language.
 */
export async function NotificationDetailPage({ id }: { id: string }) {
  const access = await openPage(LIST);
  if (access === null) return <NoAccess />;
  if (can(access.context, "notification.update")) return <NotificationEditPage id={id} />;
  const [locale, languages] = await Promise.all([getLocale(), activeLanguages()]);
  const template = await readTemplate(access.session, id, languages);
  if (template === "missing") notFound();
  if (template === "failed") return <LoadError />;
  const { versions } = template;
  const language = openingLanguage(versions, id, locale);
  const title = titleOf(template, locale);
  return (
    <>
      <PageHeader title={title} crumbs={await pageCrumbs(LIST, title)} />
      <NoticeReader
        template={template}
        version={versions.find((version) => version.language === language) ?? versions[0]}
      />
      <TechnicalName code={template.code} />
    </>
  );
}

/** Title of the tab of the browser: the notification as it is read, or "New notification". */
export async function NotificationTabTitle(
  mode: "new" | "detail" | "edit",
  id = "",
): Promise<string> {
  const t = await getTranslations("notification");
  if (mode === "new") return `${t("new")} · ${t("title")}`;
  const access = await openPage(LIST);
  const template = access === null ? "missing" : await readTemplate(access.session, id, []);
  return typeof template === "string"
    ? t("title")
    : `${titleOf(template, await getLocale())} · ${t("title")}`;
}
