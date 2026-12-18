"use client";

import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { Badge, Dialog } from "@/components/ui";
import { citationName, type ChatCitation } from "../chat-rules";

/** The backend cuts a long passage: one that does not end a sentence says it goes on. */
const passageOf = (excerpt: string) => {
  const text = excerpt.trim();
  return /[.!?…)»"]$/.test(text) ? text : `${text}…`;
};

/**
 * P8, a citation opened: the file an answer used and the passage it read there, so the person checks the answer against
 * its source. A file of the sources links to the page of the sources; an attachment belongs to this conversation only.
 * 4c: a result of the web shows what the search found and opens its page in a new tab.
 */
export function CitationDialog({
  citation,
  sourcesHref,
  onClose,
}: {
  citation: ChatCitation;
  /** The page of the sources, when the person may open it. */
  sourcesHref: string | null;
  onClose: () => void;
}) {
  const t = useTranslations("ai.chat.cite");
  const share = useTranslations("ai.share");
  const hasPassage = citation.excerpt !== null && citation.excerpt.trim() !== "";
  const tag = citation.web
    ? t("web")
    : citation.attachment
      ? t("attachment")
      : citation.fromAgency
        ? t("agency")
        : null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title", { n: citation.n })}
    >
      <div className="flex flex-col gap-3" data-testid="chat-cite-dialog">
        <div className="flex flex-wrap items-center gap-2">
          <p className="m-0 min-w-0 font-semibold [overflow-wrap:anywhere]">
            {citationName(citation)}
          </p>
          {tag === null ? null : <Badge tone="neutral">{tag}</Badge>}
        </div>
        {citation.source !== null &&
        citation.title !== null &&
        citation.source !== citation.title ? (
          <p className="m-0 text-sm text-muted [overflow-wrap:anywhere]">{citation.source}</p>
        ) : null}
        {citation.excerpt === null || !hasPassage ? (
          <p className="m-0 text-sm text-muted" data-testid="chat-cite-no-passage">
            {citation.attachment ? share("hiddenPassage") : t("noExcerpt")}
          </p>
        ) : (
          <blockquote className="m-0 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md border-s-4 border-accent bg-surface-2 px-3 py-2 text-sm [overflow-wrap:anywhere]">
            {passageOf(citation.excerpt)}
          </blockquote>
        )}
        {hasPassage ? (
          <p className="m-0 text-xs text-muted">{citation.web ? t("helpWeb") : t("help")}</p>
        ) : null}
        {citation.web && citation.url !== null ? (
          <a
            href={citation.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-accent underline [overflow-wrap:anywhere]"
            data-testid="chat-cite-open-web"
          >
            {t("openWeb")}
            <span className="sr-only"> {t("newTab")}</span>
          </a>
        ) : null}
        {sourcesHref === null || citation.attachment || citation.web ? null : (
          <Link href={sourcesHref} className="text-sm text-accent underline">
            {t("open")}
          </Link>
        )}
      </div>
    </Dialog>
  );
}
