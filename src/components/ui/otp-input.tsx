"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { cn } from "./cn";

export interface OtpInputProps {
  /** Name of the hidden field that carries the whole code when the form is submitted. */
  name: string;
  /** Visible label of the group (read by screen readers). */
  label: string;
  length?: number;
  invalid?: boolean;
  /** Puts the cursor in the first box when the step appears. */
  focusOnMount?: boolean;
  describedBy?: string;
  /** Called with the code when every box is filled. */
  onComplete?: (code: string) => void;
}

/** Code of one-time digits: one box per digit, paste of the whole code, arrows and backspace between boxes. */
export function OtpInput({
  name,
  label,
  length = 6,
  invalid = false,
  focusOnMount = false,
  describedBy,
  onComplete,
}: OtpInputProps) {
  const t = useTranslations("ui");
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, () => ""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (focusOnMount) boxes.current[0]?.focus();
  }, [focusOnMount]);

  const commit = (next: string[]) => {
    setDigits(next);
    if (next.every((digit) => digit !== "")) onComplete?.(next.join(""));
  };
  const focusBox = (index: number) => {
    boxes.current[Math.max(0, Math.min(length - 1, index))]?.focus();
  };

  const fill = (start: number, text: string) => {
    const typed = text.replaceAll(/\D/g, "").slice(0, length - start);
    if (typed === "") return;
    const next = [...digits];
    Array.from(typed).forEach((digit, offset) => {
      next[start + offset] = digit;
    });
    commit(next);
    focusBox(start + typed.length);
  };

  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // A digit replaces what the box holds (Safari does not keep the selection that the focus makes)
      event.preventDefault();
      fill(index, event.key);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...digits];
      if (next[index] !== "") {
        next[index] = "";
        commit(next);
      } else if (index > 0) {
        next[index - 1] = "";
        commit(next);
        focusBox(index - 1);
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const onPaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    fill(index, event.clipboardData.getData("text"));
  };

  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className="flex gap-2">
      {digits.map((digit, index) => (
        <input
          // The position is the identity of a box
          key={index}
          ref={(node) => {
            boxes.current[index] = node;
          }}
          value={digit}
          // One character wide by nature: without it each box asks for ~20 characters and stretches a grid parent
          size={1}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          pattern="[0-9]"
          aria-label={t("otpDigit", { index: index + 1, total: length })}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            // On-screen keyboards and autofill do not send digit keys: the new characters arrive here
            const value = event.target.value;
            fill(index, value.length > 1 && digit !== "" ? value.replace(digit, "") : value);
          }}
          onKeyDown={(event) => {
            onKeyDown(index, event);
          }}
          onPaste={(event) => {
            onPaste(index, event);
          }}
          onFocus={(event) => {
            event.target.select();
          }}
          className={cn(
            "h-[52px] min-w-0 flex-1 rounded-md border bg-surface-2 text-center font-display text-xl font-semibold text-text",
            invalid ? "border-danger" : "border-border focus:border-accent",
          )}
        />
      ))}
      <input type="hidden" name={name} value={digits.join("")} />
    </div>
  );
}
