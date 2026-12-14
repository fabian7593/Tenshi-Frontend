"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** How close to the end still counts as "at the end" (a line or two). */
const NEAR_PX = 80;

const page = () => document.scrollingElement ?? document.documentElement;
const distanceToEnd = () => {
  const element = page();
  return element.scrollHeight - element.scrollTop - element.clientHeight;
};

/**
 * Keeps the newest text of the chat in sight while an answer comes, the way chat apps do: the page follows the end while
 * the person is at the end, stops following as soon as they scroll up to read, and follows again when they reach the end.
 * The page itself scrolls (the shell has no inner scroll) and the box of the question is sticky at the bottom, so "the
 * end" is the bottom of the page: there the box sits under the last answer instead of over it. [content] is what grows.
 * `away` says the person left the end (to show "Go to the end"); `follow` goes back to it.
 */
export function useStickToBottom(content: RefObject<HTMLElement | null>) {
  const stuck = useRef(true);
  const [away, setAway] = useState(false);

  const toEnd = useCallback((smooth: boolean) => {
    window.scrollTo({ top: page().scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const follow = useCallback(
    (smooth = false) => {
      stuck.current = true;
      setAway(false);
      toEnd(smooth);
    },
    [toEnd],
  );

  useEffect(() => {
    let lastTop = page().scrollTop;
    const onScroll = () => {
      const top = page().scrollTop;
      const near = distanceToEnd() <= NEAR_PX;
      // Only the person moves the page up: a page that grows or follows the end only goes down
      if (near) stuck.current = true;
      else if (top < lastTop) stuck.current = false;
      lastTop = top;
      setAway(!stuck.current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const element = content.current;
    const observer = new ResizeObserver(() => {
      if (stuck.current) toEnd(false);
    });
    if (element !== null) observer.observe(element);
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [content, toEnd]);

  return { away, follow };
}
