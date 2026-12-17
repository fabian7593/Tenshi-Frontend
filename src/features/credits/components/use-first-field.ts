import { useEffect, useRef } from "react";

/**
 * A dialog gives the focus to its first control, which is the (i) of the first field: its note would open over the form.
 * This hands the focus to the field itself, with its text selected, as in a dialog without help. Only when nothing after
 * the (i) took the focus meanwhile.
 */
export function useFirstField() {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const first = field.current;
      const focused = document.activeElement;
      if (first === null || focused === null) return;
      if ((focused.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) === 0) return;
      first.focus();
      first.select();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  return field;
}
