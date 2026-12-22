"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Fold,
  InlineAlert,
  Input,
  Tabs,
  toast,
} from "@/components/ui";
import Link from "@/components/ui/link";
import { AiPendingNote, useAiComplete, type AiOffer } from "@/features/ai-complete";
import { codeFromName } from "@/lib/code-from-name";
import { languageName } from "@/lib/i18n/languages";
import {
  acceptedSettings,
  acceptedTexts,
  aiValuesOf,
  EMPTY_TEXTS,
  isSuggestedIn,
} from "../ai-template";
import { saveTemplateAction, type TemplateFailure } from "../template-save";
import {
  bodyOfSettings,
  bodyOfTexts,
  sameTexts,
  trimmed,
  type TemplateSettings,
  type VersionTexts,
} from "../versions";
import { SETTINGS_SHOWN, SettingsFields } from "./settings-fields";
import { TemplateAi } from "./template-ai";
import { useTemplateErrors } from "./use-template-errors";
import { VersionFields } from "./version-fields";
import { VERSION_SHOWN } from "./version-panel";

const LIST = "/platform/notification";
const CODE_MAX = 60;

/**
 * A new notification in every language of the platform at once: one tab per language, and what they share. The
 * default language is required and any other may wait (its people get the default one). "Create" saves them all; when one is
 * refused the ones before it are saved, and the same button goes on with the rest.
 */
export function TemplateCreator({
  languages,
  types,
  designs,
  offer,
}: {
  /** The active languages of the platform, the default one first. Never empty. */
  languages: readonly [string, ...string[]];
  types: readonly string[];
  designs: readonly string[];
  offer: AiOffer;
}) {
  const t = useTranslations("notification");
  const suggestions = useTranslations("aiComplete");
  const format = useFormatter();
  const router = useRouter();
  const [main] = languages;
  const first: TemplateSettings = { type: types[0] ?? "", emailTemplate: null, sendEmail: false };
  /** Empty: the name comes from the subject. Nobody has to write one; who programs the project may choose it. */
  const [code, setCode] = useState("");
  const [tab, setTab] = useState<string>(main);
  const [texts, setTexts] = useState<Readonly<Record<string, VersionTexts>>>({});
  const [settings, setSettings] = useState(first);
  // What nobody chose is not told to the AI as decided
  const [chosen, setChosen] = useState(false);
  const [done, setDone] = useState<readonly string[]>([]);
  const [failure, setFailure] = useState<TemplateFailure | null>(null);
  const [pending, start] = useTransition();
  const ai = useAiComplete({
    offer,
    values: aiValuesOf(texts, chosen ? settings : null),
    onAccept: (accepted) => {
      setTexts((current) => {
        const next = { ...current };
        for (const [language, some] of Object.entries(acceptedTexts(accepted)))
          if (!done.includes(language))
            next[language] = { ...(current[language] ?? EMPTY_TEXTS), ...some };
        return next;
      });
      setSettings((current) => acceptedSettings(accepted, current));
    },
  });
  const shared = useTemplateErrors(failure?.language === null ? failure.state : null, [
    ...SETTINGS_SHOWN,
    "code",
  ]);
  const ofVersion = useTemplateErrors(
    failure !== null && failure.language !== null ? failure.state : null,
    VERSION_SHOWN,
  );
  const held = ai.pending.length > 0;
  const textsOf = (language: string): VersionTexts => texts[language] ?? EMPTY_TEXTS;
  const isWritten = (language: string) => !sameTexts(trimmed(textsOf(language)), EMPTY_TEXTS);

  const save = () => {
    start(async () => {
      const left = languages.filter(
        (language) => !done.includes(language) && (language === main || isWritten(language)),
      );
      const result = await saveTemplateAction({
        isNew: done.length === 0,
        code: code.trim() === "" ? null : code.trim(),
        sharedId: null,
        settings: done.length === 0 ? bodyOfSettings(settings) : null,
        versions: left.map((language) => ({
          id: null,
          language,
          texts: bodyOfTexts(trimmed(textsOf(language)), null),
        })),
      });
      setDone([...done, ...result.saved]);
      if (result.code !== undefined) setCode(result.code);
      setFailure(result.failure);
      if (result.failure === null) {
        toast({ tone: "success", title: t("versions.created") });
        router.push(LIST);
      } else if (result.failure.language !== null) setTab(result.failure.language);
    });
  };

  const versionOf = (language: string) => (
    <div className="flex flex-col gap-5">
      {failure?.language !== language || ofVersion.top === undefined ? null : (
        <InlineAlert tone="danger">{ofVersion.top}</InlineAlert>
      )}
      {language === main ? null : (
        <p className="m-0 text-sm text-muted">
          {t("versions.otherLanguage", { language: languageName(main) })}
        </p>
      )}
      <fieldset disabled={done.includes(language)} className="m-0 min-w-0 border-0 p-0">
        <VersionFields
          texts={textsOf(language)}
          language={language}
          errorOf={(name) => (failure?.language === language ? ofVersion.errorOf(name) : undefined)}
          ai={ai}
          onChange={(patch) => {
            setTexts((current) => ({ ...current, [language]: { ...textsOf(language), ...patch } }));
          }}
        />
      </fieldset>
    </div>
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      data-testid="template-creator"
      onSubmit={(event) => {
        event.preventDefault();
        if (!held) save();
      }}
    >
      <Card>
        <CardContent className="flex flex-col gap-5">
          {done.length === 0 ? null : (
            <InlineAlert tone="warning">
              {t("versions.partly", { languages: format.list(done.map(languageName)) })}
            </InlineAlert>
          )}
          {shared.top === undefined ? null : <InlineAlert tone="danger">{shared.top}</InlineAlert>}
          {failure !== null && "fields" in failure.state ? (
            <InlineAlert tone="danger">{t("errors.invalid")}</InlineAlert>
          ) : null}
          <TemplateAi ai={ai} />
          <p className="m-0 text-[13px] text-muted">{t("requiredNote")}</p>
          {languages.length === 1 ? (
            versionOf(main)
          ) : (
            <Tabs
              label={t("versions.tabs")}
              value={tab}
              onValueChange={setTab}
              items={languages.map((language) => ({
                value: language,
                label: languageName(language),
                lang: language,
                ...(isSuggestedIn(ai, language)
                  ? { note: suggestions("suggested") }
                  : language === main
                    ? { note: t("versions.required") }
                    : isWritten(language)
                      ? {}
                      : { note: t("versions.optional") }),
                content: versionOf(language),
              }))}
            />
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("versions.sharedTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <fieldset
            disabled={done.length > 0}
            className="m-0 flex max-w-xl min-w-0 flex-col gap-5 border-0 p-0"
          >
            <SettingsFields
              draft={settings}
              saved={first}
              onChange={(next) => {
                setChosen(true);
                setSettings(next);
              }}
              types={types}
              designs={designs}
              errorOf={shared.errorOf}
              ai={ai}
            />
          </fieldset>
        </CardContent>
      </Card>
      <Fold
        key={shared.errorOf("code") ?? "code"}
        title={t("technical.title")}
        defaultOpen={shared.errorOf("code") !== undefined}
      >
        <Field
          label={t("fields.code")}
          error={shared.errorOf("code")}
          help={t("help.code")}
          example={t("examples.code")}
          helpLabel={t("helpMore", { field: t("fields.code") })}
          exampleLabel={t("exampleWord")}
          className="max-w-xl"
        >
          {(control) => (
            <Input
              {...control}
              value={code}
              placeholder={codeFromName(textsOf(main).subject, "notification")}
              maxLength={CODE_MAX}
              disabled={done.length > 0}
              onChange={(event) => {
                setCode(event.target.value);
              }}
            />
          )}
        </Field>
      </Fold>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" variant="primary" loading={pending} disabled={held}>
            {done.length === 0 ? t("form.create") : t("versions.createRest")}
          </Button>
          <Button asChild variant="ghost">
            <Link href={LIST}>{t("form.cancel")}</Link>
          </Button>
        </div>
        <AiPendingNote shown={held} />
      </div>
    </form>
  );
}
