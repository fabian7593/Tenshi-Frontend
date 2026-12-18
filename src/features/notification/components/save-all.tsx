"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button, toast } from "@/components/ui";
import { AiPendingNote } from "@/features/ai-complete";
import { saveTemplateAction, type SavedTemplate } from "../template-save";

/**
 * "Save everything" of the editor: after writing in several languages (or accepting what the AI suggested for all of them)
 * one button saves them, instead of one tab after another. It shows only when there is more than one thing to save.
 */
export function SaveAll({
  count,
  held,
  bodyOf,
  onResult,
}: {
  /** How many things are not saved. */
  count: number;
  /** Something suggested is not decided yet. */
  held: boolean;
  /** What to send, read when the button is pressed. */
  bodyOf: () => unknown;
  onResult: (result: SavedTemplate) => void;
}) {
  const t = useTranslations("notification.versions");
  const [pending, start] = useTransition();
  if (count < 2) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="save-all">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="primary"
          loading={pending}
          disabled={held}
          onClick={() => {
            start(async () => {
              const result = await saveTemplateAction(bodyOf());
              onResult(result);
              if (result.failure === null) toast({ tone: "success", title: t("allSaved") });
            });
          }}
        >
          {t("saveAll")}
        </Button>
        <span className="text-sm text-muted">{t("unsavedCount", { count })}</span>
      </div>
      <AiPendingNote shown={held} />
    </div>
  );
}
