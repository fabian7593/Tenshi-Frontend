"use client";

import { useState, useTransition } from "react";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Field,
  InlineAlert,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { startAgentAction } from "../actions/agents";
import type { KnowledgeView } from "../knowledge-rules";
import { runAsk, shownKinds, startChoice } from "../run-knowledge";
import { KnowledgeSwitches } from "./knowledge-switches";
import {
  readAgentForm,
  readRunCap,
  type AgentCatalog,
  type AgentFieldView,
  type AgentView,
  type FieldProblem,
} from "../agents-rules";

const asText = (value: number | null) => (value === null ? "" : String(value));

/**
 * P11: a form made from the fields of the agent, plus the cap of this run ("when it gets there, it pauses and asks
 * you") and what it may look in, when the agent takes it. The fields are checked here as the backend will; "Start" opens the run. The rules of the company may stop the
 * task before it starts: the message of the company is shown as it is.
 */
export function AgentForm({
  agent,
  caps,
  knowledge,
}: {
  agent: AgentView;
  caps: AgentCatalog["maxCredits"];
  /** What the company lets the AI use; null: it was not read, and the run goes as the company says. */
  knowledge: KnowledgeView | null;
}) {
  const t = useTranslations("ai.agents");
  const refusal = useTranslations("ai.chat.knowledge.error");
  const errors = useErrorText();
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [cap, setCap] = useState(asText(caps.default));
  const [problems, setProblems] = useState<Record<string, FieldProblem>>({});
  const [capWrong, setCapWrong] = useState(false);
  const [failure, setFailure] = useState<{ view: ErrorView; message?: string } | null>(null);
  const [same, setSame] = useState<string | null>(null);
  const help = useHelp("ai.help");
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState(() =>
    knowledge === null ? null : startChoice(knowledge, agent),
  );
  const kinds = knowledge === null ? [] : shownKinds(knowledge, agent);

  const problemText = (field: AgentFieldView): string | undefined => {
    const problem = problems[field.name];
    if (problem === undefined) return undefined;
    return t(`start.problem.${problem}`, { max: field.max ?? 0, min: field.min ?? 0 });
  };

  const submit = (again = false) => {
    const read = readAgentForm(agent.fields, values);
    const capValue = readRunCap(cap, caps.max);
    setProblems(read.problems);
    setCapWrong(capValue === undefined);
    setFailure(null);
    setSame(null);
    if (Object.keys(read.problems).length > 0 || capValue === undefined) return;
    start(async () => {
      const result = await startAgentAction({
        agent: agent.name,
        values,
        cap: capValue,
        again,
        uses: knowledge === null || choice === null ? {} : runAsk(knowledge, agent, choice),
      });
      if (result.ok === true) {
        router.push(`/ai/runs/${encodeURIComponent(result.id)}`);
        return;
      }
      if ("problems" in result) setProblems(result.problems);
      else if ("same" in result) setSame(result.same);
      else
        setFailure({
          view: result.view,
          ...(result.message === undefined ? {} : { message: result.message }),
        });
    });
  };

  return (
    <Card>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          data-testid="ai-agent-form"
        >
          {agent.fields.map((field) => (
            <Field
              key={field.name}
              label={field.label}
              {...help("agentField", field.label)}
              required={field.required}
              error={problemText(field)}
            >
              {(control) =>
                field.kind === "long_text" ? (
                  <Textarea
                    {...control}
                    name={field.name}
                    rows={6}
                    maxLength={field.max ?? undefined}
                    placeholder={field.placeholder ?? undefined}
                    value={values[field.name] ?? ""}
                    onChange={(event) => {
                      setValues({ ...values, [field.name]: event.target.value });
                    }}
                    data-testid={`ai-agent-field-${field.name}`}
                  />
                ) : field.kind === "choice" ? (
                  <Select
                    id={control.id}
                    label={field.label}
                    name={field.name}
                    value={values[field.name] ?? ""}
                    onValueChange={(value) => {
                      setValues({ ...values, [field.name]: value });
                    }}
                    options={(field.choices ?? []).map((choice) => ({
                      value: choice,
                      label: choice,
                    }))}
                    placeholder={field.placeholder ?? undefined}
                  />
                ) : (
                  <Input
                    {...control}
                    name={field.name}
                    inputMode={field.kind === "number" ? "numeric" : undefined}
                    maxLength={field.kind === "text" ? (field.max ?? undefined) : undefined}
                    placeholder={field.placeholder ?? undefined}
                    invalid={problems[field.name] !== undefined}
                    value={values[field.name] ?? ""}
                    onChange={(event) => {
                      setValues({ ...values, [field.name]: event.target.value });
                    }}
                    data-testid={`ai-agent-field-${field.name}`}
                  />
                )
              }
            </Field>
          ))}
          {knowledge === null || choice === null || kinds.length === 0 ? null : (
            <fieldset className="m-0 flex flex-col gap-3 border-0 p-0" data-testid="ai-agent-uses">
              <legend className="mb-3 p-0 text-sm font-medium">{t("start.uses")}</legend>
              <KnowledgeSwitches
                view={knowledge}
                kinds={kinds}
                choice={choice}
                onChoose={(kind, on) => {
                  setChoice({ ...choice, [kind]: on });
                }}
                busy={pending}
                testId="ai-agent-uses"
              />
              {agent.usesApp ? (
                <p className="m-0 text-sm text-muted">{t("start.usesApp")}</p>
              ) : null}
            </fieldset>
          )}
          {agent.knowledge.length === 0 && !agent.usesApp ? (
            <p className="m-0 text-sm text-muted">{t("start.onlyForm")}</p>
          ) : null}
          <Field
            label={t("start.cap")}
            {...help("runCap", t("start.cap"))}
            hint={
              caps.default === null
                ? t("start.capHintNone")
                : t("start.capHint", { count: caps.default })
            }
            error={capWrong ? t("start.capInvalid", { max: caps.max }) : undefined}
          >
            {(control) => (
              <div className="flex items-center gap-2">
                <Input
                  {...control}
                  name="max_credits"
                  inputMode="numeric"
                  className="max-w-40"
                  placeholder={caps.default === null ? t("start.capNone") : String(caps.default)}
                  invalid={capWrong}
                  value={cap}
                  onChange={(event) => {
                    setCap(event.target.value);
                  }}
                  data-testid="ai-agent-cap"
                />
                <span className="text-sm text-muted">{t("start.capUnit")}</span>
              </div>
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{t("about", { credits: agent.estimateCredits })}</Badge>
            {agent.asksApproval ? <Badge tone="warning">{t("asksApproval")}</Badge> : null}
          </div>
          {agent.asksApproval ? (
            <p className="m-0 text-sm text-muted">{t("start.approvalNote")}</p>
          ) : null}
          {failure === null ? null : (
            <InlineAlert tone="danger">
              <span data-testid="ai-agent-failed">
                {failure.message !== undefined
                  ? failure.message
                  : failure.view.reason === "out_of_bounds"
                    ? t("start.outOfBounds")
                    : failure.view.reason === "knowledge_locked" ||
                        failure.view.reason === "nothing_to_use"
                      ? refusal(failure.view.reason)
                      : errors.text(failure.view)}
              </span>
            </InlineAlert>
          )}
          {same === null ? null : (
            <InlineAlert tone="info">
              <span
                className="flex flex-wrap items-center gap-x-3 gap-y-2"
                data-testid="ai-agent-same"
              >
                {t("start.same")}
                <Link
                  href={`/ai/runs/${encodeURIComponent(same)}`}
                  className="text-accent underline"
                >
                  {t("start.openSame")}
                </Link>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => {
                    submit(true);
                  }}
                  data-testid="ai-agent-again"
                >
                  {t("start.again")}
                </Button>
              </span>
            </InlineAlert>
          )}
          <div>
            <Button type="submit" variant="primary" loading={pending} data-testid="ai-agent-start">
              {t("start.submit")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
