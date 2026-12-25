import { LeadForm } from "@/features/leads";
import { legalLinks } from "@/features/legal/server";
import { frontendConfig } from "../../../../tenshi-web.config";
import { MainButton } from "../components/main-button";
import { Title } from "../components/title";
import { PieceAccess } from "../pieces/access";
import { PieceConversation } from "../pieces/conversation";
import { PieceWindow } from "../pieces/window";
import { FORM_ID } from "../plan";
import type { SectionContext } from "../sections/context";

/** Text at one side; at the other, the product on a field of the brand color. */
function WindowHero({ context }: { context: SectionContext }) {
  const { hero, preview } = context.texts;
  return (
    <section className="lp-hero lp-hero-window" data-alone={preview === undefined || undefined}>
      <div className="lp-hero-text">
        <Title as="h1">{hero.title}</Title>
        {hero.body === undefined ? null : <p className="lp-lead">{hero.body}</p>}
        <div className="lp-hero-do">
          <MainButton context={context} />
          {hero.note === undefined ? null : <p className="lp-note">{hero.note}</p>}
        </div>
      </div>
      {preview === undefined ? null : (
        <div className="lp-field">
          <span className="lp-orb" aria-hidden="true" />
          <PieceWindow context={context} preview={preview} />
        </div>
      )}
    </section>
  );
}

/** One statement from side to side, and under it the board of who may do what. */
function StatementHero({ context }: { context: SectionContext }) {
  const { hero, access, preview } = context.texts;
  return (
    <section className="lp-hero lp-hero-statement lp-wrap">
      <Title as="h1">{hero.title}</Title>
      <div className="lp-statement-foot">
        {hero.body === undefined ? null : <p className="lp-lead">{hero.body}</p>}
        <div className="lp-hero-do">
          <MainButton context={context} />
          {hero.note === undefined ? null : <p className="lp-note">{hero.note}</p>}
        </div>
      </div>
      {access !== undefined ? (
        <PieceAccess context={context} access={access} />
      ) : preview !== undefined ? (
        <PieceWindow context={context} preview={preview} />
      ) : null}
    </section>
  );
}

/** What the AI does, before any explanation: a question, its answer and where it came from. */
function ConversationHero({ context }: { context: SectionContext }) {
  const { hero, example } = context.texts;
  return (
    <section className="lp-hero lp-hero-conversation lp-wrap">
      <div className="lp-conversation-head">
        <Title as="h1">{hero.title}</Title>
        <div>
          {hero.body === undefined ? null : <p className="lp-lead">{hero.body}</p>}
          <div className="lp-hero-do">
            <MainButton context={context} />
            {hero.note === undefined ? null : <p className="lp-note">{hero.note}</p>}
          </div>
        </div>
      </div>
      {example === undefined ? null : <PieceConversation context={context} example={example} />}
    </section>
  );
}

/** One sentence and one field on the brand color. */
function PosterHero({ context }: { context: SectionContext }) {
  const { plan, texts, actionLabel } = context;
  const { hero, form } = texts;
  return (
    <section className="lp-hero lp-hero-poster lp-on-accent">
      <div className="lp-disc" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="lp-wrap lp-poster-text">
        <Title as="h1">{hero.title}</Title>
        {hero.body === undefined ? null : <p className="lp-lead">{hero.body}</p>}
        {plan.formInHero ? (
          <div id={FORM_ID} className="lp-poster-form">
            {form?.body === undefined ? null : <p className="lp-lead">{form.body}</p>}
            <LeadForm
              kind={plan.action === "demo" ? "demo" : "waitlist"}
              layout={plan.action === "demo" ? "panel" : "line"}
              label={form?.title ?? actionLabel}
              submitLabel={actionLabel}
              privacy={legalLinks(frontendConfig.LEGAL).privacy}
            />
          </div>
        ) : (
          <div className="lp-hero-do">
            <MainButton context={context} inverse />
          </div>
        )}
        {hero.note === undefined ? null : <p className="lp-note">{hero.note}</p>}
      </div>
    </section>
  );
}

const HEROES = {
  window: WindowHero,
  statement: StatementHero,
  conversation: ConversationHero,
  poster: PosterHero,
} as const;

/** The opening of the page: four compositions (specs/150-landing.md, section 4). */
export function Hero({ context }: { context: SectionContext }) {
  const Composition = HEROES[context.plan.hero];
  return <Composition context={context} />;
}
