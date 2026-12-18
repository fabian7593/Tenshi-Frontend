import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LoadError, PageHeader } from "@/components/ui";
import { hasModule } from "@/lib/session";
import { PlatformAiTabs } from "@/features/ai/server";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { mayRebuildSearch } from "./access";
import { SearchState } from "./components/search-state";
import { getSearch } from "./dal/search";
import { SEARCH_HREF } from "./nav";

/** `/platform/ai/search` (P20): the state of the search by meaning. Without the module `embeddings` it does not exist. */
export async function SearchPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "embeddings")) notFound();
  const access = await openPage(SEARCH_HREF);
  if (access === null) return <NoAccess />;
  const [t, search] = await Promise.all([
    getTranslations("aiPrompts.search"),
    getSearch(access.session),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(SEARCH_HREF)}
      />
      <PlatformAiTabs />
      {search.ok ? (
        <SearchState initial={search.value} mayRebuild={mayRebuildSearch(context)} />
      ) : (
        <LoadError />
      )}
    </>
  );
}
