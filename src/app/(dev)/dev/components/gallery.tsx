"use client";

import { Menu } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { applyTheme } from "@/components/shell/theme-menu";
import { INDEX } from "./parts";
import { ActionsSection, FeedbackSection, LayersSection, NavigationSection } from "./sections";
import { DataSection, FormsSection } from "./sections-data";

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
      <span className="me-1 text-[13px] text-muted">{label}</span>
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

function IndexLinks({ onPick }: { onPick?: () => void }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {INDEX.map((item) => (
        <li key={item.id}>
          <a
            href={`#${item.id}`}
            onClick={onPick}
            className="flex min-h-10 items-center rounded-sm px-3 text-sm text-muted no-underline transition-colors hover:bg-surface-hover hover:text-text"
          >
            {item.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The page of components: a fixed index at the left (a menu on phones), the components at the right, and at the top the
 * theme (light/dark) and the template (neon/halo/ink). Hover, press and Tab onto any control to see those states.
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

  const chooseTheme = (next: (typeof THEMES)[number]) => {
    applyTheme(next);
    setTheme(next);
  };
  useEffect(() => {
    document.documentElement.dataset.template = template;
  }, [template]);

  return (
    <div className="min-h-dvh bg-bg text-text">
      {styles[template] === "" ? null : (
        <style nonce={nonce} suppressHydrationWarning>
          {styles[template]}
        </style>
      )}
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border bg-bg px-4 py-3">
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
        <h1 className="me-auto text-xl font-semibold">Components</h1>
        <Segmented label="Theme" value={theme} options={THEMES} onChange={chooseTheme} />
        <Segmented label="Template" value={template} options={TEMPLATES} onChange={setTemplate} />
      </header>
      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-6">
        <nav
          aria-label="Components index"
          className="sticky top-20 hidden h-fit w-56 shrink-0 lg:block"
        >
          <IndexLinks />
        </nav>
        <main className="flex min-w-0 flex-1 flex-col gap-10">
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
            onPick={() => {
              setMenu(false);
            }}
          />
        </nav>
      </Sheet>
    </div>
  );
}
