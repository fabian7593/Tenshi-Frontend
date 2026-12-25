import { PricingGrid, type PricingData } from "@/features/billing/server";
import { LeadForm } from "@/features/leads";
import { legalLinks } from "@/features/legal/server";
import type { LandingSection } from "@/lib/frontend-config/landing";
import { frontendConfig } from "../../../../tenshi-web.config";
import { MainButton } from "../components/main-button";
import { Title } from "../components/title";
import { PieceConversation } from "../pieces/conversation";
import { Piece } from "../pieces/piece";
import { FORM_ID } from "../plan";
import type { SectionContext } from "./context";

interface PartProps {
  context: SectionContext;
  plans: PricingData | null;
}

/** What it gives. `bright`: cards with a piece of the interface; `notes`: numbered like a source; else, rows. */
function Benefits({ context }: PartProps) {
  const { benefits, preview } = context.texts;
  if (benefits === undefined) return null;
  const { look } = context.plan;
  if (look === "sheet")
    return (
      <Sheet id="benefits" title={benefits.title}>
        <Rows items={benefits.items} />
      </Sheet>
    );
  if (look === "notes")
    return (
      <section id="benefits" className="lp-section lp-wrap">
        <Title as="h2">{benefits.title}</Title>
        <ol className="lp-notes">
          {benefits.items.map((item, index) => (
            <li key={item.title}>
              <span className="lp-cite" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </li>
          ))}
        </ol>
      </section>
    );
  return (
    <section id="benefits" className="lp-section lp-wrap">
      <Title as="h2">{benefits.title}</Title>
      <ul className="lp-cards">
        {benefits.items.map((item) => (
          <li key={item.title}>
            <div>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </div>
            {item.piece === undefined ? null : (
              <Piece kind={item.piece} preview={preview} locale={context.locale} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How it works. `sheet`: numbered rows; else, big numbers on one line. */
function Steps({ context }: PartProps) {
  const { steps } = context.texts;
  if (steps === undefined) return null;
  if (context.plan.look === "sheet")
    return (
      <Sheet id="steps" title={steps.title}>
        <Rows items={steps.items} numbered />
      </Sheet>
    );
  return (
    <section id="steps" className="lp-section lp-wrap">
      <Title as="h2">{steps.title}</Title>
      <ol className="lp-steps">
        {steps.items.map((item, index) => (
          <li key={item.title}>
            <span aria-hidden="true">{index + 1}</span>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Example({ context }: PartProps) {
  const { example } = context.texts;
  if (example === undefined) return null;
  return (
    <section id="example" className="lp-section lp-wrap">
      <PieceConversation context={context} example={example} />
    </section>
  );
}

/** For whom: the names large, side by side. */
function Audience({ context }: PartProps) {
  const { audience } = context.texts;
  if (audience === undefined) return null;
  return (
    <section id="audience" className="lp-section lp-wrap">
      <Title as="h2">{audience.title}</Title>
      <ul className="lp-audience">
        {audience.items.map((item) => (
          <li key={item.title}>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The real plans of the backend, with the same cards as the price page. */
function Plans({ context, plans }: PartProps) {
  const words = context.texts.plans;
  if (words === undefined || plans === null) return null;
  return (
    <section id="plans" className="lp-section lp-wrap">
      <div className="lp-head">
        <Title as="h2">{words.title}</Title>
        {words.body === undefined ? null : <p className="lp-lead">{words.body}</p>}
      </div>
      <PricingGrid {...plans} onLanding />
    </section>
  );
}

/** What protects the data, on the dark of the brand: it is the part people read twice. */
function Security({ context }: PartProps) {
  const { security } = context.texts;
  if (security === undefined) return null;
  return (
    <section id="security" className="lp-vault">
      <div className="lp-wrap">
        <Title as="h2">{security.title}</Title>
        <ul>
          {security.items.map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Questions and answers: native `details`, open with the keyboard and by the search of the browser. */
function Questions({ context }: PartProps) {
  const { questions } = context.texts;
  if (questions === undefined) return null;
  return (
    <Sheet id="questions" title={questions.title}>
      <div className="lp-questions">
        {questions.items.map((item, index) => (
          <details key={item.question} open={index === 0}>
            <summary>
              <h3>{item.question}</h3>
              <span aria-hidden="true" />
            </summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </div>
    </Sheet>
  );
}

function Form({ context }: PartProps) {
  const { form } = context.texts;
  const { plan, actionLabel } = context;
  if (form === undefined) return null;
  return (
    <section id={FORM_ID} className="lp-section lp-wrap lp-contact">
      <div>
        <Title as="h2">{form.title}</Title>
        {form.body === undefined ? null : <p className="lp-lead">{form.body}</p>}
      </div>
      <LeadForm
        kind={plan.action === "waitlist" ? "waitlist" : "demo"}
        layout={plan.action === "waitlist" ? "line" : "panel"}
        label={form.title}
        submitLabel={actionLabel}
        privacy={legalLinks(frontendConfig.LEGAL).privacy}
      />
    </section>
  );
}

/** The last word. `notes`: the box where the first question is written; else, the brand color from side to side. */
function Closing({ context }: PartProps) {
  const { closing } = context.texts;
  if (closing === undefined) return null;
  if (context.plan.look === "notes")
    return (
      <section id="closing" className="lp-section lp-wrap lp-ask">
        <div className="lp-ask-box">
          <Title as="h2">{closing.title}</Title>
          <MainButton context={context} />
        </div>
        {closing.body === undefined ? null : <p className="lp-lead">{closing.body}</p>}
      </section>
    );
  return (
    <section id="closing" className="lp-band lp-on-accent">
      <span className="lp-orb" aria-hidden="true" />
      <div className="lp-wrap">
        <Title as="h2">{closing.title}</Title>
        <div>
          {closing.body === undefined ? null : <p className="lp-lead">{closing.body}</p>}
          <MainButton context={context} inverse />
        </div>
      </div>
    </section>
  );
}

/** A title at one side and its content at the other, under a line. */
function Sheet({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="lp-section lp-wrap lp-sheet">
      <Title as="h2">{title}</Title>
      <div>{children}</div>
    </section>
  );
}

function Rows({
  items,
  numbered = false,
}: {
  items: readonly { title: string; body: string }[];
  numbered?: boolean;
}) {
  const List = numbered ? "ol" : "ul";
  return (
    <List className="lp-sheet-rows" data-numbered={numbered || undefined}>
      {items.map((item, index) => (
        <li key={item.title}>
          {numbered ? <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span> : null}
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </li>
      ))}
    </List>
  );
}

const PARTS: Readonly<Record<LandingSection, (props: PartProps) => React.ReactNode>> = {
  benefits: Benefits,
  steps: Steps,
  example: Example,
  audience: Audience,
  plans: Plans,
  security: Security,
  questions: Questions,
  form: Form,
  closing: Closing,
};

/** One section of the page, by its name in `LANDING.SECTIONS`. */
export function Section({ name, ...props }: PartProps & { name: LandingSection }) {
  const Part = PARTS[name];
  return <Part {...props} />;
}
