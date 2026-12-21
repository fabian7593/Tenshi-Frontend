"use client";

import { useTranslations } from "next-intl";
import { Badge, Checkbox, InfoTip, InlineAlert, RadioGroup } from "@/components/ui";
import Link from "@/components/ui/link";
import type { ChatFile, ChatSettings, SourceMode } from "../rules";

/** What the chat may read: every file of the company, or only the ones chosen (the menu, not the supplier prices). */
export function SourcesSection({
  files,
  settings,
  onChange,
  error,
}: {
  files: ChatFile[];
  settings: ChatSettings;
  onChange: (change: Partial<ChatSettings>) => void;
  error: string | undefined;
}) {
  const t = useTranslations("customerChat.settings");
  const readyFiles = files.filter((file) => file.ready).length;
  return (
    <section className="flex flex-col gap-4" aria-labelledby="chat-reads">
      <h3
        id="chat-reads"
        className="m-0 flex items-center gap-1.5 font-display text-base font-semibold"
      >
        {t("sources.title")}
        <InfoTip label={t("helpLabel", { name: t("sources.title") })} help={t("sources.help")} />
      </h3>
      {files.length === 0 ? (
        <InlineAlert tone="warning">
          {t("sources.none")}{" "}
          <Link href="/ai/sources" className="font-semibold underline">
            {t("sources.add")}
          </Link>
        </InlineAlert>
      ) : null}
      <RadioGroup
        label={t("sources.title")}
        value={settings.sources}
        onValueChange={(value) => {
          onChange({ sources: value as SourceMode });
        }}
        options={[
          {
            value: "all",
            label: t("sources.all"),
            hint: t("sources.allHint", { count: readyFiles }),
          },
          { value: "chosen", label: t("sources.chosen"), hint: t("sources.chosenHint") },
        ]}
      />
      {settings.sources === "chosen" ? (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" data-testid="chat-files">
          <legend className="sr-only">{t("sources.chosen")}</legend>
          {files.map((file) => (
            <div key={file.id} className="flex items-center gap-2">
              <Checkbox
                label={file.name}
                checked={settings.sourceIds.includes(file.id)}
                onChange={(event) => {
                  onChange({
                    sourceIds: event.target.checked
                      ? [...settings.sourceIds, file.id]
                      : settings.sourceIds.filter((id) => id !== file.id),
                  });
                }}
              />
              {file.ready ? null : <Badge tone="warning">{t("sources.reading")}</Badge>}
            </div>
          ))}
          {settings.sourceIds.length === 0 ? (
            <p className="m-0 text-sm text-warning">{t("sources.noneChosen")}</p>
          ) : null}
          {error === undefined ? null : (
            <p role="alert" className="m-0 text-sm text-danger">
              {error}
            </p>
          )}
        </fieldset>
      ) : null}
    </section>
  );
}
