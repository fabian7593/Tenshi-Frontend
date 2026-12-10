"use client";

import type { ReactNode } from "react";

/* Development page: the texts are fixed English labels for the people who build the UI. It is not a product screen. */

export interface GalleryItem {
  id: string;
  name: string;
  /** The name to import in code, for example `Combobox`. */
  code: string;
  /** What it is for, in one line. */
  purpose: string;
}
export interface GalleryGroup {
  id: string;
  title: string;
  items: readonly GalleryItem[];
}

const item = (id: string, name: string, code: string, purpose: string): GalleryItem => ({
  id,
  name,
  code,
  purpose,
});

/** The order of the page: groups and, in each, the components. Every export of `components/ui` is here. */
export const GROUPS: readonly GalleryGroup[] = [
  {
    id: "actions",
    title: "Actions",
    items: [
      item("button", "Button", "Button", "Starts an action. Four looks and a loading state."),
      item(
        "icon-button",
        "Icon button",
        "IconButton",
        "An action with only an icon and a tooltip.",
      ),
      item("menu", "Menu", "DropdownMenu", "A short list of actions behind one button."),
      item(
        "palette",
        "Command palette",
        "CommandPalette",
        "Search and jump to anything by keyboard.",
      ),
    ],
  },
  {
    id: "forms",
    title: "Forms",
    items: [
      item(
        "field",
        "Text field",
        "Field, Input",
        "A label, a control, a hint and an error message.",
      ),
      item("textarea", "Text area", "Textarea", "Several lines of free text."),
      item("password", "Password", "PasswordInput", "A password with a show and hide button."),
      item(
        "password-rules",
        "Password rules",
        "PasswordChecklist",
        "Shows which rules the password already meets.",
      ),
      item("otp", "One-time code", "OtpInput", "Six boxes for a code, with paste and arrows."),
      item("select", "Select", "Select", "Pick one value from a short list."),
      item("combobox", "Combobox", "Combobox", "Pick one value from a long list by typing."),
      item(
        "phone",
        "Phone input",
        "PhoneInput",
        "A phone number with country, flag and E.164 value.",
      ),
      item("radio", "Radio group", "RadioGroup", "Pick one option when all must be visible."),
      item("checkbox", "Checkbox", "Checkbox", "A yes or no that is saved with the form."),
      item("switch", "Switch", "Switch", "A setting that applies right away."),
      item("chips", "Chips", "ChipsInput", "Several short tags typed in one field."),
      item("date", "Date picker", "DatePicker", "A calendar date, typed or chosen."),
      item(
        "number",
        "Number and money",
        "NumberField",
        "Numbers and amounts formatted for the language.",
      ),
      item(
        "quantity",
        "Quantity",
        "QuantityField",
        "How many of something: minus, the number and plus.",
      ),
      item(
        "translations",
        "Translations",
        "TranslationsField",
        "The same texts in each active language; an empty one shows the original.",
      ),
      item(
        "upload",
        "File upload",
        "FileUpload",
        "Drop or choose files, with progress and errors.",
      ),
      item("copy", "Copy field", "CopyField", "A read-only value with a copy button."),
    ],
  },
  {
    id: "data",
    title: "Data",
    items: [
      item(
        "table",
        "Data table",
        "DataTable, Pagination",
        "Rows with search, sort, filters and pages.",
      ),
      item("stat", "Stat card", "StatCard", "One key figure and how it changed."),
      item(
        "description-list",
        "Description list",
        "DescriptionList",
        "Pairs of a name and its value.",
      ),
      item("badge", "Badge", "Badge", "A small status label."),
      item("avatar", "Avatar", "Avatar", "The initials of a person or account."),
      item("card", "Card", "Card", "A surface that groups related content."),
      item(
        "scroll",
        "Scroll areas",
        "HScroll, VScroll",
        "Scrolling content without a visible scrollbar line.",
      ),
    ],
  },
  {
    id: "feedback",
    title: "Feedback",
    items: [
      item("alert", "Alert", "InlineAlert", "A message inside the page, in four tones."),
      item("banner", "Banner", "Banner", "A page-wide notice that can be dismissed."),
      item("toast", "Toast", "toast, Toaster", "A short message that goes away by itself."),
      item("progress", "Progress", "Progress", "How far a task is, or that it is working."),
      item("skeleton", "Skeleton", "Skeleton", "A placeholder while content loads."),
      item("empty", "Empty state", "EmptyState", "What to show when there is nothing yet."),
      item("error", "Error state", "ErrorState, LoadError", "What to show when something failed."),
    ],
  },
  {
    id: "navigation",
    title: "Navigation",
    items: [
      item("tabs", "Tabs", "Tabs", "Switch between panels of the same page."),
      item("tab-nav", "Tab navigation", "TabNav", "Tabs that are links to other pages."),
      item("breadcrumb", "Breadcrumb", "Breadcrumb", "Shows where you are and the way back."),
      item("stepper", "Stepper", "Stepper", "The steps of a process and the current one."),
      item("accordion", "Accordion", "Accordion", "Sections that open and close."),
    ],
  },
  {
    id: "layers",
    title: "Layers",
    items: [
      item(
        "dialog",
        "Dialog",
        "Dialog, ConfirmDialog",
        "A window above the page that asks for attention.",
      ),
      item("sheet", "Sheet", "Sheet", "A panel that slides in from the edge."),
      item(
        "dropdown",
        "Dropdown",
        "DropdownMenu",
        "Choices that open under a button, with checks and radios.",
      ),
      item("tooltip", "Tooltip", "Tooltip", "A short label on hover or focus."),
      item("info-tip", "Info tip", "InfoTip", "A small help bubble next to a label."),
      item(
        "page-header",
        "Page header",
        "PageHeader",
        "Title, description and actions at the top of a page.",
      ),
    ],
  },
];

export const ALL_ITEMS = GROUPS.flatMap((group) =>
  group.items.map((entry) => ({ ...entry, group })),
);

/** The id of the group that holds an item, or of the group itself. */
export function groupOf(id: string): GalleryGroup | undefined {
  return GROUPS.find((group) => group.id === id || group.items.some((entry) => entry.id === id));
}

const TOP = "scroll-mt-[var(--gallery-top,7rem)]";

export function Group({ id, children }: { id: string; children: ReactNode }) {
  const group = GROUPS.find((entry) => entry.id === id);
  if (group === undefined) return null;
  return (
    <section aria-labelledby={id} className={`flex flex-col gap-6 ${TOP}`} id={`group-${id}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border pb-3">
        <h2 id={id} className={`text-3xl font-semibold ${TOP}`}>
          {group.title}
        </h2>
        <span className="text-sm text-muted">{group.items.length} components</span>
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}

/** One component in its own sample card: name, purpose and import, then the variants. */
export function Showcase({ id, children }: { id: string; children: ReactNode }) {
  const entry = ALL_ITEMS.find((candidate) => candidate.id === id);
  if (entry === undefined) return null;
  return (
    <article
      id={id}
      data-showcase=""
      aria-labelledby={`${id}-title`}
      className={`overflow-hidden rounded-lg border border-border bg-surface ${TOP}`}
    >
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 id={`${id}-title`} className="text-lg font-semibold">
            {entry.name}
          </h3>
          <code className="rounded-sm bg-surface-hover px-1.5 py-0.5 text-[13px] text-muted">
            {`<${entry.code}>`}
          </code>
        </div>
        <p className="m-0 text-sm text-muted">{entry.purpose}</p>
      </header>
      <div className="grid grid-cols-1 gap-6 p-5 md:grid-cols-2">{children}</div>
    </article>
  );
}

/** One variant of a component, with its small label on top. */
export function Variant({
  label,
  narrow = false,
  full = false,
  children,
}: {
  label: string;
  /** Form fields: a comfortable width (about 420 px), never the whole row. */
  narrow?: boolean;
  /** Takes the whole row of the grid (tables, wide samples). */
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${full ? "md:col-span-full" : ""}`}>
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      <div className={`flex min-w-0 flex-col gap-3 ${narrow ? "w-full max-w-[26.25rem]" : ""}`}>
        {children}
      </div>
    </div>
  );
}

/** A row of items that wrap, for buttons, badges and similar. */
export function Wrap({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}
