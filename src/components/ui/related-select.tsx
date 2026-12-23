"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { FieldControlProps } from "./field";
import type { SelectOption } from "./select";
import { Combobox } from "./combobox";

/** The search waits for the person to stop writing. */
const SEARCH_WAIT_MS = 250;

export interface RelatedSelectProps extends Partial<FieldControlProps> {
  /** Accessible name of the control. */
  label: string;
  /** Name of the form field: it sends the id of the chosen row. */
  name: string;
  /** The id of the chosen row, or "" for none. */
  value: string;
  onValueChange: (value: string) => void;
  /** The rows it shows before anyone writes, with the chosen one among them. */
  options: readonly SelectOption[];
  /** Asks the backend for the rows that match; `null` when it could not. */
  search: (text: string) => Promise<readonly SelectOption[] | null>;
  /** It may stay empty: the list starts with "None". */
  optional?: boolean;
}

/**
 * Chooses a row of another table (the service of an appointment) by its name, with a search in the whole table: nobody has
 * to know an id. Only what is chosen here is sent.
 */
export function RelatedSelect({
  name,
  value,
  onValueChange,
  options,
  search,
  optional = false,
  ...props
}: RelatedSelectProps) {
  const t = useTranslations("ui.related");
  const [text, setText] = useState("");
  const [found, setFound] = useState<readonly SelectOption[]>(options);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState(() => options.find((option) => option.value === value));
  const turn = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      turn.current += 1;
      window.clearTimeout(timer.current);
    },
    [],
  );

  const look = (written: string) => {
    window.clearTimeout(timer.current);
    turn.current += 1;
    const mine = turn.current;
    setText(written);
    setFailed(false);
    if (written.trim() === "") {
      setFound(options);
      return;
    }
    timer.current = window.setTimeout(() => {
      void search(written)
        .catch(() => null)
        .then((rows) => {
          // An older answer never replaces the one of what is written now
          if (mine !== turn.current) return;
          setFailed(rows === null);
          setFound(rows ?? []);
        });
    }, SEARCH_WAIT_MS);
  };

  const none = optional && text.trim() === "" ? [{ value: "", label: t("none") }] : [];
  const current = chosen?.value === value ? chosen : undefined;
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Combobox
        {...props}
        value={value}
        current={current}
        options={[...none, ...found]}
        onSearch={look}
        placeholder={t("choose")}
        searchPlaceholder={t("search")}
        emptyText={failed ? t("failed") : t(text.trim() === "" ? "nothing" : "noMatch")}
        onValueChange={(next) => {
          setChosen(found.find((option) => option.value === next));
          onValueChange(next);
        }}
      />
    </>
  );
}
