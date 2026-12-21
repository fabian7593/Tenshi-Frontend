import { getFormatter, getTranslations } from "next-intl/server";
import { InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { listModules } from "./dal/modules";
import { ModuleList, type ModuleView } from "./components/module-list";

/**
 * `/platform/modules`: the parts of the application and whether they are on. Read only: whoever builds the application
 * turns them on and off in its configuration (spec 130, d1).
 */
export async function ModulesPage() {
  const access = await openPage("/platform/modules");
  if (access === null) return <NoAccess />;
  const [t, format, list] = await Promise.all([
    getTranslations("modules"),
    getFormatter(),
    listModules(access.session),
  ]);
  const header = (
    <PageHeader
      title={t("title")}
      description={t("description")}
      crumbs={await pageCrumbs("/platform/modules")}
    />
  );
  if (!list.ok) {
    return (
      <>
        {header}
        <LoadError />
      </>
    );
  }
  const known = (name: string) => t.has(`names.${name}.title`);
  const titleOf = (name: string) => (known(name) ? t(`names.${name}.title`) : name);
  const views: ModuleView[] = list.value
    .map((row) => ({
      name: row.name,
      title: titleOf(row.name),
      body: known(row.name) ? t(`names.${row.name}.body`) : row.description,
      state: row.state,
      core: row.core,
      needs: row.needs.map(titleOf),
      keepsData: row.keepsData && row.state !== "on",
      since:
        row.since === null ? null : format.dateTime(new Date(row.since), { dateStyle: "medium" }),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
  const on = views.filter((view) => view.state === "on" || view.state === "needs_restart");
  const off = views.filter((view) => view.state === "off" || view.state === "not_in_mode");
  return (
    <>
      {header}
      <div className="flex flex-col gap-8">
        <InlineAlert>{t("readOnly")}</InlineAlert>
        <ModuleList
          id="modules-on"
          title={t("sections.on", { count: on.length })}
          help={t("sections.onHelp")}
          modules={on}
        />
        <ModuleList
          id="modules-off"
          title={t("sections.off", { count: off.length })}
          help={t("sections.offHelp")}
          modules={off}
        />
      </div>
    </>
  );
}
