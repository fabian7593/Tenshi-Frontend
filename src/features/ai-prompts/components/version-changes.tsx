"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Field, Select } from "@/components/ui";
import { comparedWith, versionOf, type PromptDetail, type PromptVersion } from "../rules";
import { DiffView } from "./diff-view";

/** What changes between a version and another one the person chooses: the text line by line, and the rest in a line each. */
export function VersionChanges({
  prompt,
  version,
}: {
  prompt: PromptDetail;
  version: PromptVersion;
}) {
  const t = useTranslations("aiPrompts.changes");
  const format = useFormatter();
  const [base, setBase] = useState(() => comparedWith(prompt, version.version));
  const before = versionOf(prompt, base);
  if (before === undefined) return <p className="m-0 text-sm text-muted">{t("alone")}</p>;

  const creativity = (item: PromptVersion) =>
    item.temperature === null ? t("usual") : format.number(item.temperature);
  const model = (item: PromptVersion) => item.model ?? t("usual");
  const others = [
    ...(before.temperature === version.temperature
      ? []
      : [t("creativity", { before: creativity(before), after: creativity(version) })]),
    ...(before.model === version.model
      ? []
      : [t("model", { before: model(before), after: model(version) })]),
    ...(before.shape === version.shape ? [] : [t("shape")]),
  ];
  return (
    <div className="flex flex-col gap-4">
      <Field
        label={t("compare")}
        help={t("compareHelp")}
        helpLabel={t("helpLabel", { name: t("compare") })}
        exampleLabel={t("example")}
        className="max-w-xs"
      >
        {(control) => (
          <Select
            id={control.id}
            label={t("compare")}
            value={String(before.version)}
            options={prompt.versions
              .filter((item) => item.version !== version.version)
              .map((item) => ({
                value: String(item.version),
                label: t(item.version === prompt.active ? "active" : "v", {
                  version: item.version,
                }),
              }))}
            onValueChange={(value) => {
              setBase(Number(value));
            }}
          />
        )}
      </Field>
      <p className="m-0 text-[13px] text-muted">
        {t("legend", { before: before.version, after: version.version })}
      </p>
      <DiffView
        key={`${String(before.version)}-${String(version.version)}`}
        before={before.text}
        after={version.text}
      />
      {others.length === 0 ? null : (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
          {others.map((line) => (
            <li key={line} className="[overflow-wrap:anywhere]">
              {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
