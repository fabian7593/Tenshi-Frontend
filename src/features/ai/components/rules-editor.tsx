"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  ChipsInput,
  Field,
  InlineAlert,
  Input,
  RadioGroup,
  Textarea,
} from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveRulesAction } from "../actions/rules";
import { Others, TopicsField } from "./rules-parts";
import {
  HARMFUL_LEVELS,
  rulesProblems,
  sameRules,
  type CompanyRules,
  type HarmfulLevel,
  type RulesView,
} from "../company-rules";

const isHarmful = (value: string): value is HarmfulLevel =>
  (HARMFUL_LEVELS as readonly string[]).includes(value);

/**
 * P13, the rules of the AI (4d, d26): what the AI of the company talks about and what it never does. The words and the
 * competitors are checked in code before and after the model; the topic with a short check before it. Without `ai.rules`
 * the card is read only; the rules an agency shares and the floor of the platform are shown apart, read only.
 */
export function RulesEditor({ initial }: { initial: RulesView }) {
  const t = useTranslations("ai.rules");
  const help = useHelp("ai.help");
  const format = useFormatter();
  const errors = useErrorText();
  const [view, setView] = useState(initial);
  const [rules, setRules] = useState<CompanyRules>(initial.rules);
  const [shared, setShared] = useState(initial.sharedWithClients);
  const [error, setError] = useState<ErrorView | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const editable = view.canEdit && !pending;
  const problems = rulesProblems(rules, view.limits);
  const changed = !sameRules(rules, view.rules) || shared !== view.sharedWithClients;
  const limits = view.limits;

  const change = (next: Partial<CompanyRules>) => {
    setSaved(false);
    setError(null);
    setRules((current) => ({ ...current, ...next }));
  };
  const save = () => {
    start(async () => {
      const result = await saveRulesAction({ rules, sharedWithClients: shared });
      if (result.ok === true) {
        setView(result.rules);
        setRules(result.rules.rules);
        setShared(result.rules.sharedWithClients);
        setSaved(true);
      } else setError(result.view);
    });
  };
  const count = (length: number, max: number) =>
    t("count", { chars: format.number(length), max: format.number(max) });
  const remove = (item: string) => t("remove", { item });

  return (
    <Card data-testid="ai-rules">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {view.custom ? null : (
          <p className="m-0 text-sm text-muted" data-testid="ai-rules-defaults">
            {t("defaults")}
          </p>
        )}

        <Field
          label={t("business.label")}
          {...help("business", t("business.label"))}
          hint={`${t("business.hint")} ${count(rules.business.trim().length, limits.businessChars)}`}
          error={problems.includes("business") ? t("tooLong") : undefined}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={2}
              value={rules.business}
              placeholder={t("business.placeholder")}
              disabled={!editable}
              invalid={problems.includes("business")}
              onChange={(event) => {
                change({ business: event.target.value });
              }}
              data-testid="ai-rules-business"
            />
          )}
        </Field>
        <Checkbox
          label={t("onlyWork.label")}
          hint={t("onlyWork.hint")}
          checked={rules.onlyWork}
          disabled={!editable}
          onChange={(event) => {
            change({ onlyWork: event.target.checked });
          }}
          data-testid="ai-rules-only-work"
        />

        <Field
          label={t("competitors.label")}
          {...help("competitors", t("competitors.label"))}
          hint={t("competitors.hint", { max: limits.competitors })}
          error={problems.includes("competitors") ? t("tooMany") : undefined}
        >
          {(control) => (
            <ChipsInput
              {...control}
              value={rules.competitors}
              onChange={(competitors) => {
                change({ competitors });
              }}
              removeLabel={remove}
              placeholder={t("competitors.placeholder")}
              disabled={!editable}
            />
          )}
        </Field>
        <Checkbox
          label={t("speakWell.label")}
          hint={t("speakWell.hint")}
          checked={rules.speakWell}
          disabled={!editable}
          onChange={(event) => {
            change({ speakWell: event.target.checked });
          }}
          data-testid="ai-rules-speak-well"
        />

        <TopicsField
          topics={rules.forbiddenTopics}
          max={limits.topics}
          problem={problems.includes("forbiddenTopics")}
          canEdit={view.canEdit}
          disabled={!editable}
          onChange={(forbiddenTopics) => {
            change({ forbiddenTopics });
          }}
        />

        <Field
          label={t("words.label")}
          {...help("words", t("words.label"))}
          hint={t("words.hint", { max: limits.words })}
          error={problems.includes("blockedWords") ? t("tooMany") : undefined}
        >
          {(control) => (
            <ChipsInput
              {...control}
              value={rules.blockedWords}
              onChange={(blockedWords) => {
                change({ blockedWords });
              }}
              removeLabel={remove}
              placeholder={t("words.placeholder")}
              disabled={!editable}
            />
          )}
        </Field>
        <Checkbox
          label={t("noPromises.label")}
          hint={t("noPromises.hint")}
          checked={rules.noPromises}
          disabled={!editable}
          onChange={(event) => {
            change({ noPromises: event.target.checked });
          }}
          data-testid="ai-rules-no-promises"
        />
        <section className="flex flex-col gap-2" aria-labelledby="ai-rules-harmful-title">
          <h3 id="ai-rules-harmful-title" className="m-0 text-sm font-semibold">
            {t("harmful.label")}
          </h3>
          <RadioGroup
            label={t("harmful.label")}
            name="ai-rules-harmful"
            value={rules.harmful}
            onValueChange={(value) => {
              if (isHarmful(value)) change({ harmful: value });
            }}
            options={HARMFUL_LEVELS.map((level) => ({
              value: level,
              label: t(`harmful.${level}`),
              hint: t(`harmful.${level}Hint`),
            }))}
            disabled={!editable}
          />
        </section>

        <Field
          label={t("message.label")}
          {...help("message", t("message.label"))}
          hint={`${t("message.hint")} ${count(rules.message.trim().length, limits.messageChars)}`}
          error={problems.includes("message") ? t("tooLong") : undefined}
        >
          {(control) => (
            <Input
              {...control}
              value={rules.message}
              placeholder={view.defaultMessage}
              disabled={!editable}
              onChange={(event) => {
                change({ message: event.target.value });
              }}
              data-testid="ai-rules-message"
            />
          )}
        </Field>

        {shared === null ? null : (
          <Checkbox
            label={t("share.label")}
            hint={t("share.hint")}
            checked={shared}
            disabled={!editable}
            onChange={(event) => {
              setSaved(false);
              setShared(event.target.checked);
            }}
            data-testid="ai-rules-share"
          />
        )}

        {view.agency === null ? null : <Others title={t("agency")} rules={view.agency} />}
        {view.platform === null ||
        (view.platform.forbiddenTopics.length === 0 &&
          view.platform.blockedWords.length === 0) ? null : (
          <Others
            title={t("platform")}
            rules={{
              forbiddenTopics: view.platform.forbiddenTopics,
              blockedWords: view.platform.blockedWords,
            }}
          />
        )}

        <p className="m-0 text-xs text-muted" data-testid="ai-rules-tokens">
          {t("tokens")}
          {view.checkEnabled ? "" : ` ${t("checkOff")}`}
        </p>
        {error === null ? null : <InlineAlert tone="danger">{errors.text(error)}</InlineAlert>}
        {view.canEdit ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={save}
              disabled={!changed || problems.length > 0 || pending}
              data-testid="ai-rules-save"
            >
              {pending ? t("saving") : t("save")}
            </Button>
            {saved ? (
              <span className="text-sm text-muted" role="status">
                {t("saved")}
              </span>
            ) : null}
          </div>
        ) : (
          <p className="m-0 text-sm text-muted">{t("readOnly")}</p>
        )}
      </CardContent>
    </Card>
  );
}
