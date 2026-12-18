"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InlineAlert,
  toast,
} from "@/components/ui";
import { AiPendingNote, type AiCompletion } from "@/features/ai-complete";
import { isSharedSuggested } from "../ai-template";
import { saveTemplateSettingsAction, type TemplateState } from "../template-actions";
import { bodyOfSettings, sameSettings, type TemplateSettings as Settings } from "../versions";
import { SETTINGS_SHOWN, SettingsFields } from "./settings-fields";
import { useTemplateErrors } from "./use-template-errors";

/**
 * What is the same in every version of a notification: the type, the design of the email and whether it goes by email. It is
 * shown once, outside the tabs, with its own button.
 */
export function TemplateSettings({
  id,
  settings,
  draft,
  onDraft,
  state,
  onState,
  types,
  designs,
  ai,
}: {
  /** Any version of the notification: the backend changes the three values in all of them. */
  id: string;
  /** What is saved, and what the person has on the screen. */
  settings: Settings;
  draft: Settings;
  onDraft: (settings: Settings) => void;
  /** What the last save said. */
  state: TemplateState | null;
  onState: (state: TemplateState) => void;
  types: readonly string[];
  designs: readonly string[];
  ai: AiCompletion;
}) {
  const t = useTranslations("notification");
  const [pending, start] = useTransition();
  const { errorOf, top } = useTemplateErrors(state, SETTINGS_SHOWN);
  const held = isSharedSuggested(ai);
  return (
    <Card data-testid="template-settings">
      <CardHeader>
        <CardTitle>{t("versions.sharedTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex max-w-xl flex-col gap-5">
          <p className="m-0 text-sm text-muted">{t("versions.sharedBody")}</p>
          {top === undefined ? null : <InlineAlert tone="danger">{top}</InlineAlert>}
          <SettingsFields
            draft={draft}
            saved={settings}
            onChange={onDraft}
            types={types}
            designs={designs}
            errorOf={errorOf}
            ai={ai}
          />
          <div className="flex flex-col items-start gap-2">
            <Button
              variant="secondary"
              loading={pending}
              disabled={sameSettings(draft, settings) || held}
              onClick={() => {
                start(async () => {
                  const result = await saveTemplateSettingsAction(id, bodyOfSettings(draft));
                  onState(result);
                  if (result.ok) toast({ tone: "success", title: t("versions.sharedSaved") });
                });
              }}
            >
              {t("versions.sharedSave")}
            </Button>
            <AiPendingNote shown={held} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
