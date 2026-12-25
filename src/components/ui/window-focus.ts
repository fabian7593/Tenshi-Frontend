import { useRef, type RefObject } from "react";

const FIRST_FIELD = [
  "input:not([type=hidden])",
  "textarea",
  "select",
  "[role=combobox]",
  "[role=radio]",
]
  .map((selector) => `${selector}:not(:disabled)`)
  .join(", ");

export interface WindowFocus {
  content: RefObject<HTMLDivElement | null>;
  onOpenAutoFocus: (event: Event) => void;
  onCloseAutoFocus: (event: Event) => void;
}

/**
 * Where the focus goes when a window or a side panel opens and closes: one rule for both.
 *
 * - **Open:** its first field gets it, not the (i) next to its label: the person types at once, and Escape closes the window
 *   instead of a note that opened by itself. With no field, Radix chooses.
 * - **Closed:** what had it before gets it back. Radix does it only with its own trigger, and most windows open by state:
 *   without this, who uses the keyboard goes back to the top of the page.
 */
export function useWindowFocus({ hasTrigger = false } = {}): WindowFocus {
  const opener = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  return {
    content,
    onOpenAutoFocus: (event) => {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const field = content.current?.querySelector<HTMLElement>(FIRST_FIELD);
      if (field === null || field === undefined) return;
      event.preventDefault();
      field.focus();
      // What it already says is selected, as the focus Radix gives by itself: typing writes over it
      if (field instanceof HTMLInputElement) field.select();
    },
    onCloseAutoFocus: (event) => {
      if (hasTrigger || opener.current === null || !opener.current.isConnected) return;
      event.preventDefault();
      opener.current.focus();
    },
  };
}
