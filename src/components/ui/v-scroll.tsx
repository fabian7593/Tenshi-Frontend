"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

export interface VScrollProps {
  children: ReactNode;
  /** Names the scroller for screen readers when it can scroll. */
  label?: string;
  className?: string;
}

const FADE = 28;

/**
 * The vertical twin of `HScroll` (specs/040-design-system.md, section 6): a list that scrolls with the wheel, the
 * trackpad, the finger or the keyboard, but never shows a scrollbar line. A soft fade on the edge that has more
 * content tells the user that it scrolls. It fills the height that its parent leaves (`flex-1`, `min-h-0`), and
 * `overscroll-behavior: contain` keeps the page from scrolling when the list reaches an end (no double scroll).
 */
export function VScroll({ children, label, className }: VScrollProps) {
  const node = useRef<HTMLDivElement>(null);
  // How much is hidden at each end, up to the height of the fade: a list that is a few pixels too long fades only
  // those pixels, so its last entry never looks greyed out
  const [edges, setEdges] = useState({ start: 0, end: 0 });

  const measure = useCallback(() => {
    const element = node.current;
    if (element === null) return;
    const max = element.scrollHeight - element.clientHeight;
    const position = element.scrollTop;
    const hidden = (pixels: number) => (pixels > 1 ? Math.min(FADE, Math.round(pixels)) : 0);
    const next = { start: hidden(position), end: hidden(max - position) };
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
    // `overscroll-behavior: contain` is not honored by every engine: at an end of the list (or when the list fits)
    // the wheel is stopped here, so it never moves the page behind it (no double scroll).
    const stopChaining = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const room = element.scrollHeight - element.clientHeight;
      const atStart = element.scrollTop <= 0 && event.deltaY < 0;
      const atEnd = element.scrollTop >= room - 1 && event.deltaY > 0;
      if (room <= 1 || atStart || atEnd) event.preventDefault();
    };
    element.addEventListener("wheel", stopChaining, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", stopChaining);
    };
  }, [measure]);

  const scrollable = edges.start > 0 || edges.end > 0;
  const stops = [
    edges.start > 0 ? `transparent 0, #000 ${edges.start}px` : "#000 0",
    edges.end > 0 ? `#000 calc(100% - ${edges.end}px), transparent 100%` : "#000 100%",
  ].join(", ");
  const mask = scrollable ? `linear-gradient(to bottom, ${stops})` : undefined;

  return (
    <div
      ref={node}
      onScroll={measure}
      // A scroller that can scroll must be reachable with the keyboard (arrows scroll it)
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={scrollable ? 0 : undefined}
      role={scrollable && label !== undefined ? "group" : undefined}
      aria-label={scrollable ? label : undefined}
      data-vscroll=""
      data-scrollable={scrollable || undefined}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className={cn("vscroll min-h-0 w-full flex-1", className)}
    >
      {children}
    </div>
  );
}
