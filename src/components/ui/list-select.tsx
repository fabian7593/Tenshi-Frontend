"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { offeredIn, type FieldList } from "@/lib/lists";
import type { FieldControlProps } from "./field";
import { Select } from "./select";

/** The value of "None": the list of options does not take an empty one. */
const NONE = "__none";

export interface ListSelectProps extends Partial<FieldControlProps> {
  /** Accessible name of the control. */
  label: string;
  /** Name of the form field: it sends the code of the chosen option. */
  name: string;
  /** The code of the chosen option, or "" for none. */
  value: string;
  onValueChange: (value: string) => void;
  /** The options of the platform, with the one the row already has among them. */
  list: FieldList | undefined;
  /** It may stay empty: the list starts with "None". */
  optional?: boolean;
}

/**
 * Chooses one option of a list that the platform edits (the kind of a pet), by its name. An option that was removed shows only
 * where it was already chosen. When there is nothing to choose, it says why and what to do.
 */
export function ListSelect({
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  label,
  name,
  value,
  onValueChange,
  list,
  optional = false,
}: ListSelectProps) {
  const t = useTranslations("ui.list");
  const noteId = useId();
  const options = list === undefined ? [] : offeredIn(list, value);
  const note =
    list?.ready !== true ? t("unavailable") : options.length === 0 ? t("empty") : undefined;
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select
        id={id}
        label={label}
        value={optional && value === "" && options.length > 0 ? NONE : value}
        onValueChange={(next) => {
          onValueChange(next === NONE ? "" : next);
        }}
        options={[
          ...(optional && options.length > 0 ? [{ value: NONE, label: t("none") }] : []),
          ...options.map((option) => ({ value: option.value, label: option.label })),
        ]}
        placeholder={t("choose")}
        disabled={options.length === 0}
        aria-invalid={invalid}
        aria-describedby={
          [describedBy, note === undefined ? undefined : noteId].filter(Boolean).join(" ") ||
          undefined
        }
      />
      {note === undefined ? null : (
        <p id={noteId} className="text-[13px] text-muted">
          {note}
        </p>
      )}
    </>
  );
}
