"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card, CardContent, Tabs } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import {
  canDeleteVersion,
  fallbackVersion,
  sameTexts,
  tabLanguages,
  type TemplateView,
  type VersionTexts,
} from "../versions";
import { TemplateSettings } from "./template-settings";
import { VersionPanel } from "./version-panel";

const LIST = "/platform/notification";

/**
 * The editor of a notification with one tab per active language, each named in its own language. What a person writes in a
 * tab stays there when they look at another one (its tab says "not saved"); each tab saves its own version. The type, the
 * design and "send by email" are the same in every version: they are shown once, under the tabs.
 */
export function TemplateEditor({
  id,
  template,
  languages,
  types,
  designs,
  can,
}: {
  /** The version of the address: its tab opens first. */
  id: string;
  template: TemplateView;
  /** The active languages of the platform, the default one first. */
  languages: readonly string[];
  types: readonly string[];
  designs: readonly string[];
  can: { create: boolean; delete: boolean };
}) {
  const t = useTranslations("notification.versions");
  const router = useRouter();
  const { versions } = template;
  const [tab, setTab] = useState(
    () => versions.find((version) => version.id === id)?.language ?? versions[0].language,
  );
  const [drafts, setDrafts] = useState<Readonly<Record<string, VersionTexts>>>({});
  const keep = (language: string, texts: VersionTexts) => {
    setDrafts((current) => ({ ...current, [language]: texts }));
  };
  const start = fallbackVersion(versions, languages) ?? versions[0];

  const items = tabLanguages(languages, versions).map((language) => {
    const version = versions.find((item) => item.language === language) ?? null;
    const draft = drafts[language];
    const dirty = draft !== undefined && (version === null || !sameTexts(draft, version.texts));
    const afterDelete = fallbackVersion(versions, languages, language);
    return {
      value: language,
      label: languageName(language),
      lang: language,
      ...(dirty
        ? { note: t("unsaved") }
        : version === null
          ? { note: t("untranslated") }
          : undefined),
      content: (
        <VersionPanel
          code={template.code}
          language={language}
          version={version}
          texts={draft ?? version?.texts ?? null}
          dirty={dirty}
          start={start}
          afterDelete={afterDelete}
          can={{ create: can.create, delete: can.delete && canDeleteVersion(template) }}
          onTexts={(texts) => {
            keep(language, texts);
          }}
          onSaved={(texts) => {
            keep(language, texts);
          }}
          onDeleted={() => {
            setDrafts((current) =>
              Object.fromEntries(Object.entries(current).filter(([key]) => key !== language)),
            );
            if (afterDelete === null) router.push(LIST);
            // The address names a version: when it is the one that went away, it moves to one that exists
            else if (version?.id === id) router.replace(`${LIST}/${afterDelete.id}/edit`);
            router.refresh();
          }}
        />
      ),
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent>
          <Tabs label={t("tabs")} items={items} value={tab} onValueChange={setTab} />
        </CardContent>
      </Card>
      <TemplateSettings
        id={versions[0].id}
        settings={template.settings}
        types={types}
        designs={designs}
      />
    </div>
  );
}
