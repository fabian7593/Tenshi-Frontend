import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge, LoadError, PageHeader } from "@/components/ui";
import { capabilityList } from "@/lib/capabilities";
import { can } from "@/lib/session";
import { loadCapabilities } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { TemplateEditor } from "./components/template-editor";
import {
  NotificationDetailPage as RecordPage,
  NotificationEditPage as RecordEditPage,
} from "./crud-pages.generated";
import { getNotification } from "./dal/notification.generated";
import { listVersions } from "./dal/versions";
import { toTemplate } from "./versions";

const LIST = "/platform/notification";
const ID = /^[\w-]{1,100}$/;

/** The active languages of the platform, the default one first (`GET /app/capabilities`). */
async function activeLanguages(): Promise<string[]> {
  return capabilityList(await loadCapabilities(), "notifications.languages");
}

/**
 * `/platform/notification/[id]/edit`: with one active language, the generated form of today; with more, the editor with one
 * tab per language, open on the language of the version in the address.
 */
export async function NotificationEditPage({ id }: { id: string }) {
  const languages = await activeLanguages();
  if (languages.length < 2) return <RecordEditPage id={id} />;
  const access = await openPage(LIST);
  if (access === null || !can(access.context, "notification.update")) return <NoAccess />;
  if (!ID.test(id)) notFound();
  const found = await getNotification(access.session, id);
  if (!found.ok) {
    if (found.error.kind === "http" && (found.error.status === 404 || found.error.status === 400))
      notFound();
    return <LoadError />;
  }
  const rows = await listVersions(access.session, found.value.code ?? "");
  const template = rows.ok ? toTemplate(rows.value, languages) : null;
  if (template === null) return <LoadError />;
  const [t, capabilities] = await Promise.all([
    getTranslations("notification"),
    loadCapabilities(),
  ]);
  return (
    <>
      <PageHeader
        title={template.code}
        description={t("versions.description")}
        crumbs={await pageCrumbs(LIST, template.code)}
      />
      {template.isSystem ? (
        <div>
          <Badge tone="accent">{t("protected")}</Badge>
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
