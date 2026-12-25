import { FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { SectionContext } from "../sections/context";
import type { LandingTexts } from "../texts";
import { BrandMark } from "./window";

type Example = NonNullable<LandingTexts["example"]>;

/**
 * A question, its answer and the sentence it came from: the words of the project, readable as text and marked as an
 * example. The number of the answer is the one of the source.
 */
export async function PieceConversation({
  context,
  example,
}: {
  context: SectionContext;
  example: Example;
}) {
  const t = await getTranslations("landing");
  return (
    <div className="lp-desk">
      <p className="lp-tag">{t("example")}</p>
      <div className="lp-desk-grid">
        <div className="lp-talk">
          <p className="lp-question">{example.question}</p>
          <div className="lp-answer">
            <p className="lp-answer-who">
              <BrandMark size={22} />
              {t("answer", { name: context.name })}
            </p>
            <p className="lp-answer-text">
              {example.answer}
              <span className="lp-cite" aria-hidden="true">
                1
              </span>
            </p>
          </div>
        </div>
        <figure className="lp-source">
          <figcaption>
            <FileText className="size-4" aria-hidden="true" />
            <span>
              <small>{t("source")}</small>
              {example.source.title}
            </span>
            <span className="lp-cite" aria-hidden="true">
              1
            </span>
          </figcaption>
          <blockquote>
            <p>{example.source.before}</p>
            <p>
              <mark>{example.source.quote}</mark>
            </p>
            <p>{example.source.after}</p>
          </blockquote>
        </figure>
      </div>
    </div>
  );
}
