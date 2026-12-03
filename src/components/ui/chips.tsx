"use client";

import { X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import type { FieldControlProps } from "./field";
import { cn } from "./cn";

export interface ChipsProps {
  items: readonly string[];
  /** Builds the name of a remove button, for example `(item) => "Remove " + item`. */
  removeLabel: (item: string) => string;
  onRemove?: (item: string) => void;
  className?: string;
}

/** A list of labels. With `onRemove` each one has a button that removes it. */
export function Chips({ items, removeLabel, onRemove, className }: ChipsProps) {
  return (
    <ul className={cn("m-0 flex list-none flex-wrap gap-2 p-0", className)}>
      {items.map((item) => (
        <li
          key={item}
          className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full border border-border bg-surface-2 ps-3 pe-1 text-sm"
        >
          <span className="min-w-0 truncate">{item}</span>
          {onRemove === undefined ? (
            <span className="pe-2" />
          ) : (
            <button
              type="button"
              aria-label={removeLabel(item)}
              onClick={() => {
                onRemove(item);
              }}
              className="flex size-7 cursor-pointer items-center justify-center rounded-full text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-accent-soft"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export interface ChipsInputProps extends Partial<FieldControlProps> {
  value: readonly string[];
  onChange: (value: string[]) => void;
  removeLabel: (item: string) => string;
  placeholder?: string;
  /** Accessible name of the text box when there is no `<label>`. */
  label?: string;
  disabled?: boolean;
  className?: string;
}

/** Type a label and press Enter or comma to add it; Backspace on an empty box removes the last one. */
export function ChipsInput({
  value,
  onChange,
  removeLabel,
  placeholder,
  label,
  disabled,
  className,
  id,
  ...aria
}: ChipsInputProps) {
  const [draft, setDraft] = useState("");
  function add() {
    const text = draft.trim();
    setDraft("");
    if (text !== "" && !value.includes(text)) onChange([...value, text]);
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add();
    } else if (event.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }
  return (
    <div
      className={cn(
        "flex min-h-[46px] flex-wrap items-center gap-2 rounded-md border border-border bg-surface-2 px-2 py-1.5 transition-colors duration-[var(--duration)] focus-within:border-accent hover:border-accent",
        disabled === true ? "opacity-60" : "",
        className,
      )}
    >
      {value.map((item) => (
        <span
          key={item}
          className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full bg-accent-soft ps-3 pe-1 text-sm"
        >
          <span className="min-w-0 truncate">{item}</span>
          <button
            type="button"
            disabled={disabled}
            aria-label={removeLabel(item)}
            onClick={() => {
              onChange(value.filter((other) => other !== item));
            }}
            className="flex size-7 cursor-pointer items-center justify-center rounded-full text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface disabled:cursor-not-allowed"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        id={id}
        aria-label={label}
        aria-describedby={aria["aria-describedby"]}
        aria-invalid={aria["aria-invalid"]}
        aria-required={aria["aria-required"]}
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={add}
        className="h-8 min-w-24 flex-1 bg-transparent px-1 text-[15px] text-text outline-none placeholder:text-muted/80"
      />
    </div>
  );
}
