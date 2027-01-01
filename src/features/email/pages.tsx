import { getTranslations } from "next-intl/server";
import { LoadError, PageHeader } from "@/components/ui";
import { loadLocales } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import type { SearchParams } from "@/lib/table";
import { listAnnouncements, loadAudiences, loadEmailSettings } from "./dal/email";
import { AnnouncementList } from "./components/announcement-list";
import { AnnouncementComposer } from "./components/announcement-composer";
import { EmailStatus } from "./components/email-status";

const HREF = "/platform/email";
const PAGE_SIZE = 10;

const pageOf = (value: string | string[] | undefined): number => {
  const text = Array.isArray(value) ? value[0] : value;
  return text !== undefined && /^\d{1,5}$/.test(text) && Number(text) >= 1 ? Number(text) : 1;
};

/** `/platform/email`: whether email works, a test email, and the announcements sent. */
export async function EmailPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("email");
  const page = pageOf((await searchParams).page);
  const [settings, list] = await Promise.all([
    loadEmailSettings(access.session),
    listAnnouncements(access.session, page, PAGE_SIZE),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <div className="flex flex-col gap-6">
        {settings.ok ? <EmailStatus settings={settings.value} /> : <LoadError />}
        <AnnouncementList
          rows={list.ok ? list.value.rows : []}
          total={list.ok ? list.value.total : 0}
          page={page}
          size={PAGE_SIZE}
          error={!list.ok}
        />
      </div>
    </>
  );
}

/** `/platform/email/new`: write an announcement, see who gets it and send it. */
export async function NewAnnouncementPage() {
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("email.composer");
  const [audiences, languages, settings] = await Promise.all([
    loadAudiences(access.session, ""),
    loadLocales(),
    loadEmailSettings(access.session),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF, t("title"))}
      />
      {audiences.ok ? (
        <AnnouncementComposer
          kinds={audiences.value.kinds}
          plans={audiences.value.plans}
          firstCompanies={audiences.value.companies}
          languages={[...languages]}
          subscribed={settings.ok ? settings.value.people.subscribed : null}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}
