"use client";

import { useState, useTransition } from "react";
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
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { startAgentAction } from "../actions/agents";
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
 * you"). The fields are checked here as the backend will; "Start" opens the run. The rules of the company may stop the
 * task before it starts: the message of the company is shown as it is.
 */
export function AgentForm({ agent, caps }: { agent: AgentView; caps: AgentCatalog["maxCredits"] }) {
  const t = useTranslations("ai.agents");
  const errors = useErrorText();
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [cap, setCap] = useState(asText(caps.default));
  const [problems, setProblems] = useState<Record<string, FieldProblem>>({});
  const [capWrong, setCapWrong] = useState(false);
  const [failure, setFailure] = useState<{ view: ErrorView; message?: string } | null>(null);
  const [pending, start] = useTransition();

  const problemText = (field: AgentFieldView): string | undefined => {
    const problem = problems[field.name];
    if (problem === undefined) return undefined;
    return t(`start.problem.${problem}`, { max: field.max ?? 0, min: field.min ?? 0 });
  };

  const submit = () => {
    const read = readAgentForm(agent.fields, values);
    const capValue = readRunCap(cap, caps.max);
    setProblems(read.problems);
    setCapWrong(capValue === undefined);
    setFailure(null);
    if (Object.keys(read.problems).length > 0 || capValue === undefined) return;
    start(async () => {
      const result = await startAgentAction({ agent: agent.name, values, cap: capValue });
      if (result.ok === true) {
        router.push(`/ai/runs/${encodeURIComponent(result.id)}`);
        return;
      }
      if ("problems" in result) setProblems(result.problems);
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
          <Field
            label={t("start.cap")}
            hint={t("start.capHint")}
            error={capWrong ? t("start.capInvalid", { max: caps.max }) : undefined}
          >
            {(control) => (
              <div className="flex items-center gap-2">
                <Input
                  {...control}
                  name="max_credits"
                  inputMode="numeric"
                  className="max-w-40"
                  placeholder={t("start.capNone")}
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
                    : errors.text(failure.view)}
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
