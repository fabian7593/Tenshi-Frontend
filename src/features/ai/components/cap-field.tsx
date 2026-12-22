"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button, Field, Input, toast } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { setCapAction } from "../actions/caps";
import { readCap, type CapChange, type CapsView } from "../rules";

/**
 * Saves one cap and hands the caps the backend answers to the screen; a refusal is a toast with the text of the web.
 * `pending` is shared by every row, so two saves never cross.
 */
export function useCapSaver(onSaved: (caps: CapsView) => void) {
  const t = useTranslations("ai.caps");
  const errors = useErrorText();
  const [pending, start] = useTransition();
  const save = (change: CapChange, done?: () => void) => {
    start(async () => {
      const result = await setCapAction(change);
      if (result.ok === true) {
        onSaved(result.caps);
        toast({ title: t("saved"), tone: "success" });
        done?.();
        return;
      }
      toast({ title: errors.text(result.view), tone: "danger" });
    });
  };
  return { save, pending };
}

const asText = (value: number | null) => (value === null ? "" : String(value));

/**
 * One cap typed as a whole number, with its own Save: empty removes the cap, 0 is "no AI". A value that is not a whole
 * number is refused here, before the call.
 */
export function CapField({
  about,
  label,
  hint,
  value,
  pending,
  onSave,
  testId,
}: {
  /** Whose cap it is: its text beside the (i). */
  about: "companyCap" | "roleCap";
  label: string;
  hint: string;
  value: number | null;
  pending: boolean;
  onSave: (monthlyCredits: number | null) => void;
  testId: string;
}) {
  const t = useTranslations("ai.caps");
  const help = useHelp("ai.help");
  const [text, setText] = useState(asText(value));
  const [invalid, setInvalid] = useState(false);
  const changed = text.trim() !== asText(value);
  const submit = () => {
    const read = readCap(text);
    if (read === undefined) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onSave(read);
  };
  return (
    <form
      data-testid={testId}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Field
        label={label}
        {...help(about, label)}
        hint={hint}
        error={invalid ? t("invalid") : undefined}
      >
        {(control) => (
          <div className="flex max-w-md gap-2">
            <Input
              {...control}
              className="min-w-0 flex-1"
              inputMode="numeric"
              autoComplete="off"
              placeholder={t("noCap")}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setInvalid(false);
              }}
            />
            <Button type="submit" variant="secondary" disabled={pending || !changed}>
              {t("save")}
            </Button>
          </div>
        )}
      </Field>
    </form>
  );
}
