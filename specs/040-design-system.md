# Design system

> **State:** the owner chose **option A (Neón)** for everything, with the **phone structure of option C** (a colored
> header block with rounded bottom corners, filled icon buttons, cards and a bottom tab bar) painted with the colors,
> type and glow of A. **Approved by the owner on 2026-11-30** (review artifact, page "Final": the users table, the phone
> home and the phone users list). Those screens are the visual reference for phase 1.

## 1. Principles

- **Clear before clever**: little text, one main action per screen, one step at a time in long flows.
- **Modern SaaS look**: generous spacing, soft surfaces, quiet borders, one accent color.
- **Brand from the logo of Tenshi**: neon cyan and pink on a dark base. The brand lives in tokens, so a project built
  on Tenshi changes the brand in `tenshi-frontend-config.json` without touching components.
- **Light and dark** from the first screen; `system` by default.
- **Accessible**: contrast AA for text and controls in both themes, checked by tests.

## 2. Tokens (option A, Neón)

Tokens are CSS variables consumed by Tailwind 4 (`@theme`). Names are semantic, never raw colors in components.
Fonts: **Inter** for the interface, **Unbounded** (600, 800) for the logo, page titles and big numbers, both
self-hosted with `next/font`. Chinese and Japanese use the fonts of the device (spec 090, section 8).

| Token                                   | Dark (default)                    | Light                             |
| --------------------------------------- | --------------------------------- | --------------------------------- |
| `--bg`                                  | `#07090D`                         | `#F5F7FB`                         |
| `--surface` / `--surface-2`             | `#0D1117` / `#141B26`             | `#FFFFFF` / `#EEF2F7`             |
| `--border`                              | `#1F2836`                         | `#DCE3EC`                         |
| `--text` / `--text-muted`               | `#E6EDF5` / `#8D9AAD`             | `#0B1220` / `#526075`             |
| `--accent` (cyan) / `--accent-contrast` | `#38BDF8` / `#04121C`             | `#0369A1` / `#FFFFFF`             |
| `--accent-2` (pink)                     | `#F472B6`                         | `#BE185D`                         |
| `--violet`                              | `#C4B5FD`                         | `#6D28D9`                         |
| `--success` / `--warning` / `--danger`  | `#34D399` / `#FBBF24` / `#F87171` | `#047857` / `#B45309` / `#B91C1C` |
| `--glow`                                | cyan ring + 22 px cyan halo       | soft cyan ring and shadow         |

Every pair of text and background above passes WCAG AA; the contrast test keeps it that way.

| Group  | Tokens                                                                                                                                                                             |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color  | `--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--text-muted`, `--accent`, `--accent-contrast`, `--accent-2`, `--success`, `--warning`, `--danger`, `--info`, `--focus` |
| Radius | `--radius-sm`, `--radius`, `--radius-lg`, `--radius-full`                                                                                                                          |
| Shadow | `--shadow-sm`, `--shadow`, `--shadow-lg`, `--glow` (brand glow, used sparingly)                                                                                                    |
| Type   | `--font-sans` (interface), `--font-display` (logo and big titles), `--font-mono`; scale 12–14–16–18–20–24–30–36                                                                    |
| Space  | 4 px base: 1, 2, 3, 4, 5, 6, 8, 10, 12, 16                                                                                                                                         |
| Motion | `--ease`, durations 120 / 180 / 240 ms; all motion off with `prefers-reduced-motion`                                                                                               |

## 3. Components (`src/components/ui`)

| Group    | Components                                                                                                                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actions  | Button (primary, secondary, ghost, danger; sizes; loading), IconButton, DropdownMenu, CommandPalette (Ctrl/Cmd + K)                                                                                                         |
| Forms    | Form, Field (label, help, error), Input, PasswordInput, Textarea, Select, Combobox, Checkbox, Switch, RadioGroup, DatePicker, OtpInput (2FA), FileDrop                                                                      |
| Data     | DataTable (server pagination; sort, filters and search in the URL; column visibility; row and bulk actions; cards on small screens), Pagination, KeyValueList, Badge, StatusDot, Avatar, Stat, Timeline (audit, run events) |
| Feedback | Toast, InlineAlert, Dialog, ConfirmDialog (typed confirmation for irreversible actions), Sheet (side panel), Tooltip, Skeleton, EmptyState, ErrorState, Progress                                                            |
| Layout   | PageHeader (title, description, actions), Card, Tabs, Stepper, SplitView (list and detail), Breadcrumbs                                                                                                                     |
| AI       | ChatThread, MessageBubble with citations, StreamingText, RunStatus                                                                                                                                                          |

Rules: every component works with the keyboard, has a visible focus, takes a `className` only through `cn()`, and has
a test of its accessible name and states.

## 4. Shell

- **Sidebar** with the areas as sections (Workspace, Organization, Platform), collapsible to icons.
- **Phones (under 768 px), structure of option C**: a header block in `--surface` with rounded bottom corners that
  holds the page title, filled icon buttons (theme, primary action) and the search field; content in cards; a
  **bottom tab bar** with up to four entries (`mobile: "tab"` in `nav.ts`) plus "More", which opens the full menu as a
  sheet. Between 768 and 1024 px the sidebar is a drawer opened from the top bar.
- **Top bar**: page title or breadcrumbs, command palette, organization switcher (multi-tenant), notifications,
  theme, language, user menu (account, sign out).
- **Content**: max width for reading pages, full width for tables; skeletons shaped like the page while loading.

## 5. Screen patterns

| Pattern                  | Use                                                        |
| ------------------------ | ---------------------------------------------------------- |
| List → detail → form     | Every CRUD feature (generated)                             |
| Settings list and detail | Account and organization settings                          |
| Wizard (Stepper)         | Long flows: first setup, 2FA, payment with proof           |
| Dashboard                | Home of each area: stats, recent activity, shortcuts       |
| Auth card                | Sign-in, register, recover: one card, the logo, one action |

## 6. Responsive

Mobile first. Breakpoints of Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536). Tested at 320, 375,
414, 768, 1024, 1280, 1440, 1920 and 2560 px: no page-level horizontal scroll, nothing cut, touch targets of 44 px.
Tables turn into cards under `md`.

**Horizontal scrollers** (chip rows, tabs, a table that is still too wide) scroll with the finger, the trackpad or
Shift + wheel, but **never show a scrollbar line**: `scrollbar-width: none` and `::-webkit-scrollbar { display: none }`,
with a soft fade on the edge that has more content, so the user knows it scrolls. One component (`HScroll`) does this;
nothing else sets `overflow-x`.

## 7. Tables (standard for every list)

Every list screen uses the `DataTable` and has, **by default**:

| Feature    | Behavior                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Search     | One box, debounced, `q` in the URL                                                                                                              |
| Filters    | The columns marked filterable (status, role, dates…) as chips or a filter sheet; active filters shown as removable chips                        |
| Sort       | Click on a sortable column header (asc → desc → none); `aria-sort` on the header; `sort` and `order` in the URL                                 |
| Pagination | Server side: page, page size (10, 25, 50, 100), total; `page` and `size` in the URL                                                             |
| Columns    | Column visibility menu; **column priority** so the table fits its box: low-priority columns hide first on narrower screens instead of scrolling |
| Rows       | Row actions menu; optional selection with bulk actions                                                                                          |
| States     | Skeleton rows while loading, empty state (with the main action), "no results" state with "Clear filters", error state with "Try again"          |
| Phones     | Cards with the same data, the same search, filters, sort (a "Sort by" menu) and pagination ("Load more")                                        |

The URL holds the whole state of the table, so a link or a reload shows the same view. Sorting, search and filters run
in the backend (Tenshi 2.1, item 5 of [080-backend-2.1.md](080-backend-2.1.md)).

## 8. Interaction states (standard for everything the user can press)

Every interactive element answers the pointer, the keyboard and the touch in a visible and consistent way. The owner
found buttons without a visible hover: this section is the rule that prevents it.

| State | Rule |
|-------|------|
| Cursor | `cursor: pointer` on everything that can be pressed (buttons, links, menu items, tabs, chips, clickable rows and cards, checkboxes, switches, selects); `not-allowed` when disabled. Tailwind 4 no longer sets it for buttons, so it is set once in the base styles |
| Hover | Clearly visible, never only a 10 % brightness change: primary gets a lighter fill and a stronger glow; secondary and ghost get a `--surface-2` fill and an accent border or text; danger gets a darker fill; links get the underline; rows and cards get a `--surface-2` background. Hover styles apply only on devices that hover (`@media (hover: hover)`), so a tap on a phone does not leave a stuck hover |
| Pressed | `:active` darkens one step and moves the element 1 px down (no movement with `prefers-reduced-motion`) |
| Focus | `:focus-visible` shows the 2 px accent ring with a 2 px offset on every element, never removed without a replacement |
| Selected / current | `aria-current`, `aria-selected`, `aria-pressed` and `data-state="on"` share one look per component (accent-soft fill and accent text or indicator) |
| Disabled | 50 % opacity, no hover, no pressed, `aria-disabled` or `disabled`; the reason is shown in a tooltip or a help text when it is not obvious |
| Loading | The button keeps its width, shows a spinner, sets `aria-busy="true"` and ignores more clicks |
| Motion | 150 ms ease for color, background, border and shadow; 100 ms for the pressed movement; nothing animates with `prefers-reduced-motion: reduce` |

The states come from tokens (`--accent-hover`, `--accent-active`, `--surface-hover`, `--danger-hover`), never from
raw colors, so a brand change keeps them right. An end-to-end test hovers and presses every button variant, the
sidebar entries, the menu items, a table row and a chip, and checks that the computed style changes and the cursor is a
pointer; the page of components in the docs shows every state side by side.
