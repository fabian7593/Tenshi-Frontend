"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

export interface HScrollProps {
  children: ReactNode;
  /** Names the scroller for screen readers when it can scroll. */
  label?: string;
  className?: string;
  /** Labels of the arrow buttons (already translated). */
  previousLabel?: string;
  nextLabel?: string;
  /** Turn the vertical wheel into a sideways scroll while there is room (default). Tables turn it off. */
  wheel?: boolean;
}

const FADE = 28;

/**
 * The one horizontal scroller (specs/040-design-system.md, section 6): it scrolls with the finger, the trackpad or
 * Shift + wheel, but never shows a scrollbar line. A soft fade on the edge that has more content tells the user
 * that it scrolls. Nothing else in the application sets `overflow-x`.
 */
export function HScroll({
  children,
  label,
  className,
  previousLabel,
  nextLabel,
  wheel = true,
}: HScrollProps) {
  const t = useTranslations("ui.scroll");
  const node = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const element = node.current;
    if (element === null) return;
    const max = element.scrollWidth - element.clientWidth;
    const position = Math.abs(element.scrollLeft);
    const next = { start: position > 1, end: max - position > 1 };
    setEdges((previous) =>
      previous.start === next.start && previous.end === next.end ? previous : next,
    );
  }, []);

  useEffect(() => {
    measure();
    const element = node.current;
    if (element === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of Array.from(element.children)) observer.observe(child);
    // The vertical wheel moves the list sideways only while it has room in that direction (never traps the page).
    const onWheel = (event: WheelEvent) => {
      if (!wheel || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const room = element.scrollWidth - element.clientWidth;
      const left = element.scrollLeft;
      if (room <= 1 || (event.deltaY < 0 && left <= 0) || (event.deltaY > 0 && left >= room - 1))
        return;
      event.preventDefault();
      element.scrollLeft += event.deltaY;
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    // Drag with the mouse; a click or a text selection that does not move is left alone.
    let startX = 0;
    let startLeft = 0;
    let down = false;
    let dragged = false;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if ((event.target as Element).closest("a,button,input,select,textarea,label,[role=button]"))
        return;
      down = true;
      dragged = false;
      startX = event.clientX;
      startLeft = element.scrollLeft;
    };
    const onMove = (event: PointerEvent) => {
      if (!down) return;
      const dx = event.clientX - startX;
      if (!dragged && Math.abs(dx) < 5) return;
      if (!dragged) {
        dragged = true;
        element.setPointerCapture(event.pointerId);
        element.dataset.dragging = "";
      }
      element.scrollLeft = startLeft - dx;
    };
    const onUp = () => {
      down = false;
      delete element.dataset.dragging;
    };
    const onClickCapture = (event: MouseEvent) => {
      if (dragged) {
        event.stopPropagation();
        event.preventDefault();
        dragged = false;
      }
    };
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    element.addEventListener("click", onClickCapture, true);
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
      element.removeEventListener("click", onClickCapture, true);
    };
  }, [measure, wheel]);

  const nudge = (direction: 1 | -1) => {
    const element = node.current;
    if (element === null) return;
    element.scrollBy({
      left: direction * Math.max(160, element.clientWidth * 0.8),
      behavior: "smooth",
    });
  };

  const scrollable = edges.start || edges.end;
  const stops = [
    edges.start ? `transparent 0, #000 ${FADE}px` : "#000 0",
    edges.end ? `#000 calc(100% - ${FADE}px), transparent 100%` : "#000 100%",
  ].join(", ");
  const mask = scrollable ? `linear-gradient(to right, ${stops})` : undefined;

  const arrow = (direction: 1 | -1, shown: boolean) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={direction === 1 ? (nextLabel ?? t("next")) : (previousLabel ?? t("previous"))}
      onClick={() => {
        nudge(direction);
      }}
      className={cn(
        "absolute top-1/2 z-10 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border",
        "bg-surface text-text shadow-card transition-opacity duration-[var(--duration)] hover:bg-surface-2",
        direction === 1 ? "end-1" : "start-1",
        shown ? "[@media(pointer:fine)]:flex" : "hidden",
      )}
    >
      {direction === 1 ? (
        <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
      ) : (
        <ChevronLeft aria-hidden className="size-4 rtl:rotate-180" />
      )}
    </button>
  );

  return (
    <div className="relative min-w-0 max-w-full">
      <div
        ref={node}
        onScroll={measure}
        // A scroller that can scroll must be reachable with the keyboard (arrows scroll it)
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={scrollable ? 0 : undefined}
        role={scrollable && label !== undefined ? "group" : undefined}
        aria-label={scrollable ? label : undefined}
        data-scrollable={scrollable || undefined}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className={cn(
          "hscroll min-w-0 max-w-full [@media(pointer:fine)]:cursor-grab [&[data-dragging]]:cursor-grabbing [&[data-dragging]]:select-none",
          className,
        )}
      >
        {children}
      </div>
      {arrow(-1, edges.start)}
      {arrow(1, edges.end)}
    </div>
  );
}
