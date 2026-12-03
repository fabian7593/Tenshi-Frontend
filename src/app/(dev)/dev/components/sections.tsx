"use client";

import { Inbox, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Breadcrumb,
  Button,
  CommandPalette,
  ConfirmDialog,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  IconButton,
  InlineAlert,
  Sheet,
  Skeleton,
  Stepper,
  toast,
  Tooltip,
} from "@/components/ui";

import { Row, Section } from "./parts";
import { FeedbackMore, NavigationMore } from "./sections-more";

export function ActionsSection() {
  const variants = ["primary", "secondary", "ghost", "danger"] as const;
  const [palette, setPalette] = useState(false);
  return (
    <Section id="actions" title="Actions">
      <h3 className="text-base font-semibold">Button</h3>
      {variants.map((variant) => (
        <Row key={variant} label={variant}>
          <Button variant={variant}>Default</Button>
          <Button variant={variant} disabled>
            Disabled
          </Button>
          <Button variant={variant} loading>
            Loading
          </Button>
          <Button variant={variant} size="sm">
            Small
          </Button>
        </Row>
      ))}
      <h3 className="text-base font-semibold">Icon button</h3>
      <Row label="icon button">
        <IconButton label="Add" variant="default">
          <Plus />
        </IconButton>
        <IconButton label="Delete" variant="filled">
          <Trash2 />
        </IconButton>
        <IconButton label="Delete (disabled)" variant="ghost" disabled>
          <Trash2 />
        </IconButton>
      </Row>
      <h3 className="text-base font-semibold">Dropdown menu</h3>
      <Row label="menu">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label="Row actions" tooltip={false}>
              <MoreHorizontal />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>
              <Pencil aria-hidden="true" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger>
              <Trash2 aria-hidden="true" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Row>
      <h3 className="text-base font-semibold">Command palette</h3>
      <Row label="palette">
        <Button
          variant="secondary"
          onClick={() => {
            setPalette(true);
          }}
        >
          <Search aria-hidden="true" />
          Open the palette
        </Button>
      </Row>
      <CommandPalette
        open={palette}
        onOpenChange={setPalette}
        groups={[
          {
            id: "go",
            heading: "Go to",
            items: [
              { id: "users", label: "Users", icon: Inbox },
              { id: "settings", label: "Settings", keywords: ["account"] },
            ],
          },
        ]}
        onSelect={() => {
          setPalette(false);
        }}
      />
    </Section>
  );
}

export function FeedbackSection() {
  return (
    <Section id="feedback" title="Feedback">
      {(["info", "success", "warning", "danger"] as const).map((tone) => (
        <InlineAlert key={tone} tone={tone}>
          Alert {tone}
        </InlineAlert>
      ))}
      <Row label="toast">
        <Button
          variant="secondary"
          onClick={() => {
            toast({ title: "Saved", description: "The change was saved.", tone: "success" });
          }}
        >
          Show a toast
        </Button>
      </Row>
      <Row label="tooltip">
        <Tooltip content="A short label">
          <Button variant="secondary">Hover me</Button>
        </Tooltip>
      </Row>
      <div className="flex flex-col gap-2" role="group" aria-label="Loading">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-10 w-full" />
      </div>
      <EmptyState
        icon={Inbox}
        title="Nothing here yet"
        description="Nothing matches these filters."
        action={<Button variant="primary">Add one</Button>}
      />
      <ErrorState
        title="Something went wrong"
        description="Try again in a moment."
        reference="REF-1234"
        referenceLabel="Reference"
      />
      <FeedbackMore />
    </Section>
  );
}

export function NavigationSection() {
  const steps = [
    { id: "a", label: "Account" },
    { id: "b", label: "Security" },
    { id: "c", label: "Done" },
  ];
  const [tab, setTab] = useState("one");
  return (
    <Section id="navigation" title="Navigation">
      <Breadcrumb
        crumbs={{
          label: "Where you are",
          items: [
            { label: "Platform", href: "#navigation" },
            { label: "Users", href: "#navigation" },
            { label: "Ana Rojas" },
          ],
          backLabel: "Back to Users",
        }}
      />
      <div role="tablist" aria-label="Tabs" className="flex gap-1 border-b border-border">
        {["one", "two", "three"].map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="tab-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => {
              setTab(id);
            }}
            className={`-mb-px min-h-11 rounded-t-md border-b-2 px-3.5 text-sm font-medium transition-colors ${tab === id ? "border-accent bg-accent-soft text-text" : "border-transparent text-muted hover:bg-surface-hover hover:text-text"}`}
          >
            Tab {id}
          </button>
        ))}
      </div>
      <div
        id="tab-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="text-sm text-muted"
      >
        Content of tab {tab}.
      </div>
      <Stepper steps={steps} current={1} label="Steps" />
      <NavigationMore />
    </Section>
  );
}

export function LayersSection() {
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sheet, setSheet] = useState(false);
  return (
    <Section id="layers" title="Layers">
      <Row label="open">
        <Button
          variant="secondary"
          onClick={() => {
            setDialog(true);
          }}
        >
          Open dialog
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            setConfirm(true);
          }}
        >
          Open confirmation
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setSheet(true);
          }}
        >
          Open side panel
        </Button>
      </Row>
      <Dialog
        open={dialog}
        onOpenChange={setDialog}
        title="A dialog"
        description="Focus stays inside; Esc closes it."
        footer={
          <Button
            variant="primary"
            onClick={() => {
              setDialog(false);
            }}
          >
            Close
          </Button>
        }
      >
        <p className="text-sm">Anything can go in here.</p>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this record?"
        description="This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        confirmVariant="danger"
        onConfirm={() => {
          setConfirm(false);
        }}
      />
      <Sheet
        open={sheet}
        onOpenChange={setSheet}
        title="Side panel"
        description="Slides in from the edge."
      >
        <p className="text-sm">Panel content.</p>
      </Sheet>
    </Section>
  );
}
