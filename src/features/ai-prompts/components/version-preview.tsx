"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Field, InlineAlert, Textarea } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { previewAction } from "../actions/prompts";
import { readableKey, type PromptVersion } from "../rules";
import { settled } from "../settled";
import { usePromptError } from "../use-prompt-error";
import { TextBox } from "./text-box";

/**
 * The text the AI would get, with the blanks filled in: the server writes it, exactly as in a real answer, and no model
 * is asked. The values stay while the person goes from one version to another, to compare them with the same example.
 */
export function VersionPreview({
  promptKey,
  version,
  values,
  onValues,
}: {
  promptKey: string;
  version: PromptVersion;
  values: Readonly<Record<string, string>>;
  onValues: (values: Readonly<Record<string, string>>) => void;
}) {
  const t = useTranslations("aiPrompts.preview");
  const errorText = usePromptError();
  const [text, setText] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  if (version.blanks.length === 0)
    return (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted">{t("noBlanks")}</p>
        <TextBox label={t("result")} text={version.text} />
      </div>
    );

  const show = () => {
    setFailure(null);
    start(async () => {
      // A blank nobody filled is shown with its name, so the reader sees where it goes
      const filled = Object.fromEntries(
        version.blanks.map((name) => {
          const value = values[name] ?? "";
          return [name, value.trim() === "" ? `[${readableKey(name)}]` : value];
        }),
      );
      const result = await settled(
        previewAction({ key: promptKey, version: version.version, values: filled }),
      );
      if (result.ok === true) setText(result.value);
      else setFailure(result.view);
    });
  };
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        show();
      }}
      data-testid="prompt-preview"
    >
      <p className="m-0 text-sm text-muted">{t("body")}</p>
      {version.blanks.map((name) => (
        <Field
          key={name}
          label={readableKey(name)}
          help={t("sampleHelp")}
          helpLabel={t("helpLabel", { name: readableKey(name) })}
          exampleLabel={t("example")}
          hint={t("goesIn", { blank: `{{${name}}}` })}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={2}
              value={values[name] ?? ""}
              onChange={(event) => {
                onValues({ ...values, [name]: event.target.value });
              }}
            />
          )}
        </Field>
      ))}
      <Button type="submit" variant="primary" className="self-start" loading={pending}>
        {t("show")}
      </Button>
      {failure === null ? null : (
        <InlineAlert tone="danger">{errorText(failure, "preview")}</InlineAlert>
      )}
      <div aria-live="polite">
        {text === null ? null : <TextBox label={t("result")} text={text} />}
      </div>
    </form>
  );
}
