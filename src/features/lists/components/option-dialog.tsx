"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  Dialog,
  Field,
  InlineAlert,
  Input,
  Textarea,
  TranslationsField,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useHelp } from "@/lib/i18n/use-help";
import {
  translationsDraft,
  translationsPatch,
  type TranslationsDraft,
} from "@/lib/i18n/translations";
import { saveOptionAction } from "../actions";
import {
  OPTION_DESCRIPTION_MAX,
  OPTION_NAME_MAX,
  isNameTaken,
  type EditableOption,
} from "../rules";
import { useListAction } from "./use-list-action";

/**
 * Adds an option to a list or edits one. It only asks for a name; the description and the names in other languages are
 * optional. The code that the rows keep is made by the backend, and nobody sees it.
 */
export function OptionDialog({
  type,
  option,
  options,
  languages,
  onClose,
}: {
  type: string;
  /** `null`: a new one. */
  option: EditableOption | null;
  /** The options the list has now: two with the same name could not be told apart. */
  options: readonly EditableOption[];
  /** The active languages of the platform, the default one first. */
  languages: readonly string[];
  onClose: () => void;
}) {
  const t = useTranslations("lists.form");
  const help = useHelp("lists.help");
  const errors = useErrorText();
  const { run, pending, failure } = useListAction();
  const saved = option?.translations ?? {};
  const [name, setName] = useState(option?.name ?? "");
  const [description, setDescription] = useState(option?.description ?? "");
  const [texts, setTexts] = useState<TranslationsDraft>(translationsDraft(saved, languages));
  const [wrongName, setWrongName] = useState<"required" | "taken" | null>(null);

  const issueOf = (field: string, label: string): string | undefined => {
    const issue = failure?.issues?.find((item) => item.field === field);
    return issue === undefined ? undefined : errors.issueText(issue, label);
  };
  const nameError =
    wrongName === null
      ? issueOf("name", t("name"))
      : wrongName === "taken"
        ? t("taken")
        : errors.issueText({ field: "name", code: "required" }, t("name"));
  const descriptionError = issueOf("description", t("description"));
  // What is not about one of the two fields is said above the buttons
  const other = failure !== undefined && nameError === undefined && descriptionError === undefined;

  const submit = () => {
    const wrong =
      name.trim() === ""
        ? "required"
        : isNameTaken(options, name, option?.id ?? null)
          ? "taken"
          : null;
    setWrongName(wrong);
    if (wrong !== null) return;
    run(
      () =>
        saveOptionAction(
          type,
          option?.id ?? null,
          { name, description },
          translationsPatch(saved, texts) ?? null,
        ),
      t(option === null ? "added" : "saved"),
      onClose,
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(option === null ? "addTitle" : "editTitle")}
      description={option === null ? undefined : t("editBody")}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label={t("name")} required error={nameError} {...help("name", t("name"))}>
          {(control) => (
            <Input
              {...control}
              name="name"
              autoComplete="off"
              value={name}
              maxLength={OPTION_NAME_MAX}
              onChange={(event) => {
                setName(event.target.value);
                setWrongName(null);
              }}
            />
          )}
        </Field>
        <Field
          label={t("description")}
          error={descriptionError}
          {...help("description", t("description"))}
        >
          {(control) => (
            <Textarea
              {...control}
              name="description"
              rows={2}
              value={description}
              maxLength={OPTION_DESCRIPTION_MAX}
              onChange={(event) => {
                setDescription(event.target.value);
              }}
            />
          )}
        </Field>
        {/* Whoever fills a form reads only the name of an option: the description is for who edits the list */}
        <TranslationsField
          languages={languages}
          value={texts}
          onChange={setTexts}
          original={{ name, description: "" }}
          fields={["name"]}
          nameMax={OPTION_NAME_MAX}
        />
        {other ? <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending} data-testid="option-save">
            {t(option === null ? "add" : "save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
