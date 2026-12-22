import { useEffect, useRef } from "react";

/**
 * A dialog gives the focus to its first control, which is the (i) of the first field: its note would open over the form.
 * This hands the focus to the field itself, with its text selected, as in a dialog without help. Only when nothing after
 * the (i) took the focus meanwhile. [find] names another first control (a list without a ref, such as a combobox); when it
 * finds none, the field of the ref is the first one.
 */
export function useFirstField(find?: () => HTMLElement | null) {
  const field = useRef<HTMLInputElement>(null);
  const finder = useRef(find);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const first = finder.current?.() ?? field.current;
      const focused = document.activeElement;
      if (first === null || focused === null) return;
      if ((focused.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) === 0) return;
      first.focus();
      if (first instanceof HTMLInputElement) first.select();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  return field;
}
