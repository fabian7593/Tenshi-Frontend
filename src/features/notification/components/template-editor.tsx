"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Card, CardContent, Tabs } from "@/components/ui";
import { useAiComplete, type AiOffer } from "@/features/ai-complete";
import { languageName } from "@/lib/i18n/languages";
import {
  acceptedSettings,
  acceptedTexts,
  aiValuesOf,
  EMPTY_TEXTS,
  isSuggestedIn,
} from "../ai-template";
import type { TemplateState } from "../template-actions";
import {
  bodyOfSettings,
  bodyOfTexts,
  canDeleteVersion,
  fallbackVersion,
  openingLanguage,
  sameSettings,
  sameTexts,
  tabLanguages,
  trimmed,
  type TemplateView,
  type VersionTexts,
} from "../versions";
import { NoticePanel } from "./notice-panel";
import { SaveAll } from "./save-all";
import { TemplateAi } from "./template-ai";
import { TemplateSettings } from "./template-settings";
import { VersionPanel } from "./version-panel";

const LIST = "/platform/notification";
/** Where the state of what every version shares is kept, beside the one of each language. */
const SHARED = "*";

/**
 * The editor of a notification with one tab per active language, each named in its own language. What a person writes in a
 * tab stays there when they look at another one (its tab says "not saved"); each tab saves its own version, and with more
 * than one changed "Save everything" saves them together. The type, the design and "send by email" are the same in every
 * version: they are shown once, under the tabs. A notice the platform sends by itself has its own panel and none of those
 * settings: the code decides them.
 */
export function TemplateEditor({
  id,
  template,
  languages,
  types,
  designs,
  can,
  offer = null,
}: {
  /** The version of the address (`openingLanguage` says which tab opens first). */
  id: string;
  template: TemplateView;
  /** The active languages of the platform, the default one first. */
  languages: readonly string[];
  types: readonly string[];
  designs: readonly string[];
  can: { create: boolean; delete: boolean };
  /** "Complete with AI" (`aiOfferOf`): a notice of the system has none. */
  offer?: AiOffer;
}) {
  const t = useTranslations("notification.versions");
  const suggestions = useTranslations("aiComplete");
  const notices = useTranslations("notification.notice");
  const router = useRouter();
  const { versions } = template;
  const reader = useLocale();
  const [tab, setTab] = useState(() => openingLanguage(versions, id, reader));
  const [drafts, setDrafts] = useState<Readonly<Record<string, VersionTexts>>>({});
  const [settings, setSettings] = useState(template.settings);
  const [states, setStates] = useState<Readonly<Record<string, TemplateState>>>({});
  const keep = (language: string, texts: VersionTexts) => {
    setDrafts((current) => ({ ...current, [language]: texts }));
  };
  const say = (place: string, state: TemplateState) => {
    setStates((current) => ({ ...current, [place]: state }));
  };
  const forget = (language: string) => {
    setDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== language)),
    );
  };
  const start = fallbackVersion(versions, languages) ?? versions[0];
  // A version the AI writes starts empty, and not with the texts of another language: only the link is the same
  const blank: VersionTexts = { ...EMPTY_TEXTS, actionUrl: start.texts.actionUrl };
  const saved = Object.fromEntries(versions.map((version) => [version.language, version.texts]));
  const ai = useAiComplete({
    offer,
    values: aiValuesOf({ ...saved, ...drafts }, settings),
    onAccept: (accepted) => {
      setDrafts((current) => {
        const next = { ...current };
        for (const [language, texts] of Object.entries(acceptedTexts(accepted)))
          next[language] = { ...(current[language] ?? saved[language] ?? blank), ...texts };
        return next;
      });
      setSettings((current) => acceptedSettings(accepted, current));
    },
  });

  const unsaved = Object.keys(drafts).filter((language) => {
    const [draft, before] = [drafts[language], saved[language]];
    return draft !== undefined && (before === undefined || !sameTexts(draft, before));
  });
  const items = tabLanguages(languages, versions).map((language) => {
    const version = versions.find((item) => item.language === language) ?? null;
    const draft = drafts[language];
    const dirty = unsaved.includes(language);
    const suggested = isSuggestedIn(ai, language);
    const afterDelete = fallbackVersion(versions, languages, language);
    const note = suggested
      ? suggestions("suggested")
      : dirty
        ? t("unsaved")
        : version === null
          ? t("untranslated")
          : version.notice?.customized === true
            ? notices("changedNote")
            : undefined;
    const onTexts = (texts: VersionTexts) => {
      keep(language, texts);
    };
    return {
      value: language,
      label: languageName(language),
      lang: language,
      ...(note === undefined ? {} : { note }),
      content:
        version !== null && version.notice !== null ? (
          <NoticePanel
            code={template.code}
            version={version}
            notice={version.notice}
            texts={draft ?? version.texts}
            dirty={dirty}
            onTexts={onTexts}
            onSaved={onTexts}
            onRestored={() => {
              forget(language);
              router.refresh();
            }}
          />
        ) : (
          <VersionPanel
            code={template.code}
            language={language}
            version={version}
            texts={draft ?? version?.texts ?? (suggested ? blank : null)}
            dirty={dirty}
            start={start}
            afterDelete={afterDelete}
            can={{
              // The versions of a notice of the system are made by the backend
              create: can.create && !template.isNotice,
              delete: can.delete && canDeleteVersion(template),
            }}
            state={states[language] ?? null}
            onState={(state) => {
              say(language, state);
            }}
            ai={ai}
            onTexts={onTexts}
            onSaved={onTexts}
            onDeleted={() => {
              forget(language);
              if (afterDelete === null) router.push(LIST);
              // The address names a version: when it is the one that went away, it moves to one that exists
              else if (version?.id === id) router.replace(`${LIST}/${afterDelete.id}/edit`);
              router.refresh();
            }}
          />
        ),
    };
  });
  const changedSettings = !sameSettings(settings, template.settings);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-5">
          <TemplateAi ai={ai} />
          {items.length === 1 ? (
            items[0]?.content
          ) : (
            <Tabs label={t("tabs")} items={items} value={tab} onValueChange={setTab} />
          )}
        </CardContent>
      </Card>
      {template.isNotice ? null : (
        <>
          <TemplateSettings
            id={versions[0].id}
            settings={template.settings}
            draft={settings}
            onDraft={setSettings}
            state={states[SHARED] ?? null}
            onState={(state) => {
              say(SHARED, state);
            }}
            types={types}
            designs={designs}
            ai={ai}
          />
          <SaveAll
            count={unsaved.length + (changedSettings ? 1 : 0)}
            held={ai.pending.length > 0}
            bodyOf={() => ({
              isNew: false,
              code: template.code,
              sharedId: versions[0].id,
              settings: changedSettings ? bodyOfSettings(settings) : null,
              versions: unsaved.map((language) => ({
                id: versions.find((version) => version.language === language)?.id ?? null,
                language,
                texts: bodyOfTexts(trimmed(drafts[language] ?? blank), saved[language] ?? null),
              })),
            })}
            onResult={({ saved: done, failure }) => {
              for (const language of done) {
                keep(language, trimmed(drafts[language] ?? blank));
                say(language, { ok: true });
              }
              if (failure === null) return;
              say(failure.language ?? SHARED, failure.state);
              if (failure.language !== null) setTab(failure.language);
            }}
          />
        </>
      )}
    </div>
  );
}
