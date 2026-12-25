import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { loadCapabilities } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { capabilityList } from "@/lib/capabilities";
import { can } from "@/lib/session";
import { ListCards } from "./components/list-cards";
import { OptionList } from "./components/option-list";
import { listLists, listOptions } from "./dal/lists";
import { LIST_PERMISSIONS as P, isListType } from "./rules";

const HREF = "/platform/lists";
/** One call for the title of the tab and the page. */
const listsOnce = cache(listLists);

/** `/platform/lists`: every list the forms of the app take their options from. */
export async function ListsPage() {
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const [t, lists] = await Promise.all([getTranslations("lists"), listsOnce(access.session)]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      {lists.ok ? <ListCards lists={lists.value} /> : <LoadError />}
    </>
  );
}

/** The browser tab of a list: "Kinds of pet · Lists of options". */
export async function listTabTitle(type: string): Promise<string> {
  const t = await getTranslations("lists");
  const access = await openPage(HREF);
  const lists = access === null ? null : await listsOnce(access.session);
  const list = lists?.ok === true ? lists.value.find((row) => row.type === type) : undefined;
  return list === undefined ? t("title") : `${list.name} · ${t("title")}`;
}

/** `/platform/lists/[type]`: the options of one list, in the order people see them, to add, edit, move and remove. */
export async function ListPage({ type }: { type: string }) {
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  if (!isListType(type)) notFound();
  const [t, lists, options, capabilities] = await Promise.all([
    getTranslations("lists.options"),
    listsOnce(access.session),
    listOptions(access.session, type),
    loadCapabilities(),
  ]);
  if (!lists.ok || !options.ok) return <LoadError />;
  const list = lists.value.find((row) => row.type === type);
  if (list === undefined) notFound();
  return (
    <>
      <PageHeader
        title={list.name}
        description={list.description ?? t("description")}
        crumbs={await pageCrumbs(HREF, list.name)}
      />
      {list.used ? null : <InlineAlert>{t("unused")}</InlineAlert>}
      <OptionList
        type={type}
        options={options.value}
        languages={capabilityList(capabilities, "languages")}
        may={{
          create: can(access.context, P.create),
          update: can(access.context, P.update),
          remove: can(access.context, P.remove),
        }}
      />
    </>
  );
}
