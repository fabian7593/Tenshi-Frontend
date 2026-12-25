"use client";

import { Menu, X } from "lucide-react";
import { useRef, type ReactNode } from "react";

/**
 * The menu of a phone. It is a native `details`, so it opens without JavaScript; with it, choosing a link of the page or
 * pressing Escape closes it.
 */
export function MobileMenu({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current !== null) menu.current.open = false;
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the listeners only close it
    <details
      ref={menu}
      className="lp-menu"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || menu.current?.open !== true) return;
        close();
        menu.current.querySelector("summary")?.focus();
      }}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a") !== null) close();
      }}
    >
      <summary aria-label={label}>
        <Menu className="lp-menu-open size-5" aria-hidden="true" />
        <X className="lp-menu-close size-5" aria-hidden="true" />
      </summary>
      <div className="lp-menu-panel">{children}</div>
    </details>
  );
}
