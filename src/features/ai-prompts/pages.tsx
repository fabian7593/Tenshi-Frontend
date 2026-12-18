import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { LoadError, PageHeader } from "@/components/ui";
import { hasModule } from "@/lib/session";
import { parseTableState, type SearchParams } from "@/lib/table";
import { PlatformAiTabs } from "@/features/ai/server";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { mayPrompts, promptRights } from "./access";
import { DescribeButton } from "./components/describe-button";
import { PromptScreen } from "./components/prompt-screen";
import { PromptsTable } from "./components/prompts-table";
import { getPrompt, listPrompts } from "./dal/prompts";
import { getResults } from "./dal/results";
import { PROMPTS_HREF } from "./nav";
import { isKnown, pageOfPrompts, PROMPT_KEY, promptWords, PROMPTS_TABLE } from "./rules";

/** The name and the explanation of the prompts that come with Tenshi, in the language of the person. */
async function knownTexts(): Promise<(key: string) => string> {
  const t = await getTranslations("aiPrompts.known");
  return (key) => t(key as "ai_chat.name");
}

/** `/platform/ai/prompts` (P18): the prompts of the AI. Without the module `prompts` the page does not exist. */
export async function PromptsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { context } = await requireContext();
  if (!hasModule(context, "prompts")) notFound();
  const access = await openPage(PROMPTS_HREF);
  if (access === null) return <NoAccess />;
  const [t, known, locale, state, list] = await Promise.all([
    getTranslations("aiPrompts.list"),
    knownTexts(),
    getLocale(),
    searchParams.then((params) => parseTableState(params, PROMPTS_TABLE)),
    listPrompts(access.session),
  ]);
  const lines = list.ok ? list.value.map((row) => ({ ...row, ...promptWords(row, known) })) : [];
  const { rows, total } = pageOfPrompts(lines, state, locale);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(PROMPTS_HREF)}
      />
      <PlatformAiTabs />
      <PromptsTable
        rows={rows}
        total={total}
        state={state}
        error={!list.ok}
        mayCreate={mayPrompts(context, "create")}
        now={new Date().toISOString()}
      />
    </>
  );
}

/** `/platform/ai/prompts/<key>` (P19): one prompt, its versions, how they do and which one answers. */
export async function PromptPage({ promptKey }: { promptKey: string }) {
  const { context } = await requireContext();
  if (!hasModule(context, "prompts") || !PROMPT_KEY.test(promptKey)) notFound();
  const access = await openPage(PROMPTS_HREF);
  if (access === null || !mayPrompts(context, "read")) return <NoAccess />;
  const [prompt, results, known] = await Promise.all([
    getPrompt(access.session, promptKey),
    getResults(access.session, promptKey, new Date()),
    knownTexts(),
  ]);
  if (!prompt.ok && prompt.error.kind === "http" && prompt.error.status === 404) notFound();
  const words = promptWords(
    prompt.ok ? prompt.value : { key: promptKey, description: null },
    known,
  );
  const rights = promptRights(context);
  return (
    <>
      <PageHeader
        title={words.name}
        {...(words.about === "" ? {} : { description: words.about })}
        crumbs={await pageCrumbs(PROMPTS_HREF, words.name)}
        actions={
          prompt.ok && rights.edit && !isKnown(promptKey) ? (
            <DescribeButton promptKey={promptKey} about={words.about} />
          ) : undefined
        }
      />
      <PlatformAiTabs />
      {prompt.ok ? (
        <PromptScreen
          prompt={prompt.value}
          results={results}
          credits={hasModule(context, "credits")}
          companies={context.tenancy === "multi"}
          rights={rights}
          person={context.user.id}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}
