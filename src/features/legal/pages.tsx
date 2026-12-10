import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { InlineAlert } from "@/components/ui";
import { frontendConfig } from "../../../tenshi-web.config";
import { MarkdownView } from "./components/markdown-view";
import { loadLegalText } from "./documents";
import { legalLinks, type LegalKind } from "./links";
import { parseMarkdown, splitTitle } from "./markdown";

/** The tab title of a legal page. */
export async function legalTitle(kind: LegalKind): Promise<string> {
  return (await getTranslations("legal"))(`${kind}.title`);
}

/**
 * `/terms` and `/privacy`, public. The text is the project's own file for the language of the person (or the example
 * template, marked as such); a project that keeps the page on another site (`LEGAL.<name>.SOURCE = "link"`) sends the
 * visitor there. The payment providers ask for both addresses, and the sign-up and the checkout link to them.
 */
export async function LegalPage({ kind }: { kind: LegalKind }) {
  const link = legalLinks(frontendConfig.LEGAL)[kind];
  if (link.external) redirect(link.href);
  const [t, locale] = await Promise.all([getTranslations("legal"), getLocale()]);
  const text = await loadLegalText(kind, locale, frontendConfig.I18N.DEFAULT_LOCALE);
  const { title, rest } = splitTitle(parseMarkdown(text.markdown));
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6" data-testid="legal-page">
      <h1
        className="font-display text-3xl font-bold md:text-4xl"
        lang={title === null ? undefined : text.language}
      >
        {title ?? t(`${kind}.title`)}
      </h1>
      {text.isTemplate ? (
        <InlineAlert tone="info">
          <p className="m-0" data-testid="legal-template">
            {t("template")}
          </p>
        </InlineAlert>
      ) : null}
      {/* The text keeps its own language: a project may have written it in fewer languages than the web speaks */}
      <div lang={text.language}>
        <MarkdownView blocks={rest} />
      </div>
    </article>
  );
}
