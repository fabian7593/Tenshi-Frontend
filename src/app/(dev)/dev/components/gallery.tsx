"use client";

import { Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { applyTheme } from "@/components/shell/theme-menu";
import { ALL_ITEMS, GROUPS, groupOf } from "./parts";
import { ActionsSection, LayersSection } from "./sections";
import { FormsSection } from "./sections-data";
import { DataSection, FeedbackSection } from "./sections-more";
import { NavigationSection } from "./sections-nav";

type Template = "neon" | "halo" | "ink";
const TEMPLATES: readonly Template[] = ["neon", "halo", "ink"];
const THEMES = ["light", "dark"] as const;

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      {/* On a phone the name of the group is only for screen readers: the buttons say enough and the bar stays short */}
      <span className="me-1 hidden text-[13px] text-muted sm:inline">{label}</span>
      {options.map((option) => (
        <Button
          key={option}
          size="sm"
          variant={value === option ? "primary" : "secondary"}
          aria-pressed={value === option}
          onClick={() => {
            onChange(option);
          }}
        >
          {option}
        </Button>
      ))}
    </div>
  );
}

const linkBase =
  "flex items-center rounded-sm border-s-2 px-3 no-underline transition-colors hover:bg-surface-hover hover:text-text";

function IndexLinks({ active, onPick }: { active: string; onPick: (id: string) => void }) {
  const activeGroup = groupOf(active)?.id;
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {GROUPS.map((group) => (
        <li key={group.id}>
          <a
            href={`#${group.id}`}
            onClick={() => {
              onPick(group.id);
            }}
            aria-current={activeGroup === group.id ? "true" : undefined}
            className={`${linkBase} min-h-9 text-sm ${activeGroup === group.id ? "border-accent font-bold text-text" : "border-transparent text-muted"}`}
          >
            {group.title}
          </a>
          <ul className="m-0 mt-1 flex list-none flex-col p-0 ps-3">
            {group.items.map((entry) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  onClick={() => {
                    onPick(entry.id);
                  }}
                  aria-current={active === entry.id ? "true" : undefined}
                  className={`${linkBase} min-h-8 text-[13px] ${active === entry.id ? "border-accent bg-accent-soft font-bold text-text" : "border-transparent text-muted"}`}
                >
                  {entry.name}
                </a>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/**
 * The page of components: a fixed index at the left that follows the reading (a menu on phones), the components in
 * sample cards at the right, and at the top the theme (light/dark) and the template (neon/halo/ink).
 */
export function Gallery({
  styles,
  nonce,
}: {
  styles: Record<Template, string>;
  nonce: string | undefined;
}) {
  const [theme, setTheme] = useState<(typeof THEMES)[number] | null>(null);
  const [template, setTemplate] = useState<Template>("neon");
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState<string>(ALL_ITEMS[0]?.id ?? "");
  const header = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const visible = useRef(new Set<string>());
  const moved = useRef(false);
  const quiet = useRef(0);
  const pick = (id: string) => {
    // A click on the index jumps by itself: the hash stays as the link made it for a moment.
    quiet.current = Date.now() + 1200;
    const group = GROUPS.find((entry) => entry.id === id);
    setActive(group === undefined ? id : (group.items[0]?.id ?? id));
  };

  const chooseTheme = (next: (typeof THEMES)[number]) => {
    applyTheme(next);
    setTheme(next);
  };
  useEffect(() => {
    document.documentElement.dataset.template = template;
  }, [template]);

  // The height of the fixed bar drives scroll-margin-top, so a title is never hidden under it.
  useEffect(() => {
    const bar = header.current;
    if (bar === null) return;
    const measure = () => {
      document.documentElement.style.setProperty(
        "--gallery-top",
        `${String(Math.ceil(bar.getBoundingClientRect().height) + 16)}px`,
      );
    };
    measure();
    // A link with a hash was already followed before the bar was measured: follow it again with the right margin.
    const target = window.location.hash.slice(1);
    if (target !== "") document.getElementById(target)?.scrollIntoView();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Scrollspy: the first component (in page order) that crosses the band under the bar is the active one.
  useEffect(() => {
    // A thin band at a line just under the bar: the component that holds the line is the one being read.
    const line = Math.ceil(header.current?.getBoundingClientRect().height ?? 0) + 40;
    const rest = Math.max(0, window.innerHeight - line - 2);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.current.add(entry.target.id);
          else visible.current.delete(entry.target.id);
        }
        const first = ALL_ITEMS.find((item) => visible.current.has(item.id));
        if (first !== undefined) setActive(first.id);
      },
      { rootMargin: `-${String(line)}px 0px -${String(rest)}px 0px` },
    );
    for (const item of ALL_ITEMS) {
      const node = document.getElementById(item.id);
      if (node !== null) observer.observe(node);
    }
    const seen = visible.current;
    return () => {
      observer.disconnect();
      seen.clear();
    };
  }, []);

  // The hash follows the reading, without jumping.
  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    if (Date.now() < quiet.current) return;
    if (window.location.hash !== `#${active}`) {
      window.history.replaceState(null, "", `#${active}`);
    }
  }, [active]);

  // The index scrolls by itself so the active item is always in sight.
  useEffect(() => {
    const box = nav.current;
    const link = box?.querySelector<HTMLElement>(`a[href="#${active}"]`);
    if (box === null || link === null || link === undefined) return;
    const boxRect = box.getBoundingClientRect();
    const rect = link.getBoundingClientRect();
    if (rect.top < boxRect.top + 8) box.scrollTop += rect.top - boxRect.top - 8;
    else if (rect.bottom > boxRect.bottom - 8) box.scrollTop += rect.bottom - boxRect.bottom + 8;
  }, [active]);

  const where = ALL_ITEMS.find((item) => item.id === active);
  return (
    <div className="min-h-dvh bg-bg text-text">
      {styles[template] === "" ? null : (
        <style nonce={nonce} suppressHydrationWarning>
          {styles[template]}
        </style>
      )}
      <header
        ref={header}
        className="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-bg px-4 py-2 sm:gap-x-6 sm:py-3"
      >
        <Button
          variant="secondary"
          size="sm"
          className="lg:hidden"
          onClick={() => {
            setMenu(true);
          }}
        >
          <Menu aria-hidden="true" />
          Index
        </Button>
        <h1 className="me-auto text-base font-semibold sm:text-xl">Components</h1>
        <Segmented label="Theme" value={theme} options={THEMES} onChange={chooseTheme} />
        <Segmented label="Template" value={template} options={TEMPLATES} onChange={setTemplate} />
        {where === undefined ? null : (
          <p data-testid="where" className="m-0 w-full text-[13px] text-muted lg:hidden">
            {where.group.title} › <span className="font-medium text-text">{where.name}</span>
          </p>
        )}
      </header>
      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-6">
        <nav
          ref={nav}
          aria-label="Components index"
          className="sticky top-[var(--gallery-top,7rem)] hidden max-h-[calc(100dvh-var(--gallery-top,7rem)-1rem)] w-60 shrink-0 self-start overflow-y-auto overscroll-contain scroll-thin lg:block"
        >
          <IndexLinks active={active} onPick={pick} />
        </nav>
        <main className="flex min-w-0 flex-1 flex-col gap-16 pb-24">
          <ActionsSection />
          <FormsSection />
          <DataSection />
          <FeedbackSection />
          <NavigationSection />
          <LayersSection />
        </main>
      </div>
      <Sheet open={menu} onOpenChange={setMenu} side="left" title="Index" hideTitle>
        <nav aria-label="Components menu">
          <IndexLinks
            active={active}
            onPick={(id) => {
              pick(id);
              setMenu(false);
            }}
          />
        </nav>
      </Sheet>
    </div>
  );
}
