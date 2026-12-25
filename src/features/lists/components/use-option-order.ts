"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { ErrorView } from "@/lib/api-error";
import { orderOptionsAction } from "../actions";
import { inOrder, movedBy, type EditableOption } from "../rules";
import { answerOf } from "./use-list-action";

export type Step = -1 | 1;
/** The mark of a button that moves an option: the focus finds it again in its new place. */
export const moveMark = (id: number, step: Step): string => `${step === -1 ? "up" : "down"}-${id}`;

/**
 * The order of a list while somebody moves its options: the screen changes at once and the whole order is saved behind. Moves
 * made while one is being saved are saved together after it. A failed save puts the order that is saved back on the screen.
 */
export function useOptionOrder(
  type: string,
  options: readonly EditableOption[],
  onFail: (view: ErrorView) => void,
): {
  shown: readonly EditableOption[];
  move: (id: number, step: Step) => readonly number[];
  listRef: RefObject<HTMLUListElement | null>;
} {
  const router = useRouter();
  const [order, setOrder] = useState<readonly number[] | null>(null);
  const shown = order === null ? options : inOrder(options, order);
  const saving = useRef(false);
  const next = useRef<readonly number[] | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pressed = useRef<{ id: number; step: Step } | null>(null);

  // The option takes its button with it; at the end of the list that button is off, and the other one gets the focus
  useEffect(() => {
    const last = pressed.current;
    if (last === null) return;
    pressed.current = null;
    const button = (step: Step) =>
      listRef.current?.querySelector<HTMLButtonElement>(
        `[data-move="${moveMark(last.id, step)}"]:not(:disabled)`,
      );
    (button(last.step) ?? button(last.step === -1 ? 1 : -1))?.focus();
  }, [order]);

  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    while (next.current !== null) {
      const ids = next.current;
      next.current = null;
      const result = await answerOf(() => orderOptionsAction(type, ids));
      if (result.ok === true) continue;
      next.current = null;
      setOrder(null);
      onFail(result.view);
      router.refresh();
    }
    saving.current = false;
  };

  const move = (id: number, step: Step): readonly number[] => {
    const ids = movedBy(
      shown.map((option) => option.id),
      id,
      step,
    );
    pressed.current = { id, step };
    setOrder(ids);
    next.current = ids;
    void save();
    return ids;
  };
  return { shown, move, listRef };
}
