"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

export interface HScrollProps {
  children: ReactNode;
  /** Names the scroller for screen readers when it can scroll. */
  label?: string;
  className?: string;
}

const FADE = 28;

/**
 * The one horizontal scroller (specs/040-design-system.md, section 6): it scrolls with the finger, the trackpad or
 * Shift + wheel, but never shows a scrollbar line. A soft fade on the edge that has more content tells the user
 * that it scrolls. Nothing else in the application sets `overflow-x`.
 */
export function HScroll({ children, label, className }: HScrollProps) {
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
    return () => {
      observer.disconnect();
    };
  }, [measure]);

  const scrollable = edges.start || edges.end;
  const stops = [
    edges.start ? `transparent 0, #000 ${FADE}px` : "#000 0",
    edges.end ? `#000 calc(100% - ${FADE}px), transparent 100%` : "#000 100%",
  ].join(", ");
  const mask = scrollable ? `linear-gradient(to right, ${stops})` : undefined;

  return (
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
      className={cn("hscroll min-w-0 max-w-full", className)}
    >
      {children}
    </div>
  );
}
