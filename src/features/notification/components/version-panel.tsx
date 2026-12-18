"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog, InlineAlert, toast } from "@/components/ui";
import { AiPendingNote, type AiCompletion } from "@/features/ai-complete";
import { languageName } from "@/lib/i18n/languages";
import { isSuggestedIn } from "../ai-template";
import { deleteVersionAction, saveVersionAction, type TemplateState } from "../template-actions";
import { bodyOfTexts, trimmed, type TemplateVersion, type VersionTexts } from "../versions";
import { SendTestButton } from "./send-test-button";
import { useTemplateErrors } from "./use-template-errors";
import { VersionFields } from "./version-fields";

/** The fields of a version, by their name in the contract: a refusal about one of them shows in it. */
export const VERSION_SHOWN = [
  "subject",
  "email_message",
  "notification_message",
  "another_message",
  "action_text",
  "action_url",
];

/** Asks before deleting one version, and says what is left: the rest of the versions, or nothing (it was the last one). */
function DeleteVersion({
  version,
  fallback,
  onDeleted,
}: {
  version: TemplateVersion;
  /** The version people of this language get afterwards (`null`: this was the only one). */
  fallback: TemplateVersion | null;
  onDeleted: () => void;
}) {
  const t = useTranslations("notification.versions");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<TemplateState | null>(null);
  const [pending, start] = useTransition();
  const { top } = useTemplateErrors(state, []);
  const language = languageName(version.language);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setState(null);
      }}
      trigger={<Button variant="secondary">{t("delete")}</Button>}
      title={fallback === null ? t("deleteLastTitle") : t("deleteTitle", { language })}
      description={
        fallback === null
          ? t("deleteLastBody")
          : t("deleteBody", { language: languageName(fallback.language) })
      }
      confirmLabel={t("deleteConfirm")}
      cancelLabel={t("cancel")}
      pending={pending}
      error={top}
      onConfirm={() => {
        start(async () => {
          const result = await deleteVersionAction(version.id);
          if (!result.ok) {
            setState(result);
            return;
          }
          setOpen(false);
          toast({ tone: "success", title: t("deleted", { language }) });
          onDeleted();
        });
      }}
    />
  );
}

/**
 * The tab of one language. Without a version it says which one people get instead and offers to write it, starting from
 * that text. With one, its texts, "Save", "Send me a test" (what is saved, so it waits for the save) and "Delete".
 */
export function VersionPanel({
  code,
  language,
  version,
  texts,
  dirty,
  start: source,
  afterDelete,
  can,
  state,
  onState,
  ai,
  onTexts,
  onSaved,
  onDeleted,
}: {
  code: string;
  language: string;
  /** `null`: not written yet. */
  version: TemplateVersion | null;
  /** What the person sees: their unsaved text, else the saved one. `null`: nothing written and nobody is writing it. */
  texts: VersionTexts | null;
  dirty: boolean;
  /** The version a new one starts from, which is also the one people of this language get today. */
  start: TemplateVersion;
  afterDelete: TemplateVersion | null;
  can: { create: boolean; delete: boolean };
  /** What the last save of this version said. */
  state: TemplateState | null;
  onState: (state: TemplateState) => void;
  ai: AiCompletion;
  onTexts: (texts: VersionTexts) => void;
  onSaved: (texts: VersionTexts) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("notification.versions");
  const [pending, run] = useTransition();
  const { errorOf, top } = useTemplateErrors(state, VERSION_SHOWN);
  const held = isSuggestedIn(ai, language);
  if (texts === null)
    return (
      <div className="flex flex-col items-start gap-4" data-testid="version-missing">
        <p className="m-0 text-sm">{t("missing", { language: languageName(source.language) })}</p>
        {can.create ? (
          <Button
            variant="primary"
            onClick={() => {
              onTexts(source.texts);
            }}
          >
            {t("write")}
          </Button>
        ) : null}
      </div>
    );
  return (
    <form
      className="flex flex-col gap-5"
      data-testid="version-form"
      onSubmit={(event) => {
        event.preventDefault();
        const next = trimmed(texts);
        run(async () => {
          const result = await saveVersionAction(
            { id: version?.id ?? null, code, language },
            bodyOfTexts(next, version?.texts ?? null),
          );
          onState(result);
          if (!result.ok) return;
          toast({ tone: "success", title: t("saved", { language: languageName(language) }) });
          onSaved(next);
        });
      }}
    >
      {top === undefined ? null : <InlineAlert tone="danger">{top}</InlineAlert>}
      <VersionFields
        texts={texts}
        language={language}
        errorOf={errorOf}
        ai={ai}
        onChange={(patch) => {
          onTexts({ ...texts, ...patch });
        }}
      />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" variant="primary" loading={pending} disabled={!dirty || held}>
            {t("save")}
          </Button>
          {version === null ? null : <SendTestButton id={version.id} disabled={dirty} />}
          {version !== null && can.delete ? (
            <DeleteVersion version={version} fallback={afterDelete} onDeleted={onDeleted} />
          ) : null}
        </div>
        <AiPendingNote shown={held} />
        {version !== null && dirty ? (
          <p className="m-0 text-[13px] text-muted">{t("saveFirst")}</p>
        ) : null}
      </div>
    </form>
  );
}
