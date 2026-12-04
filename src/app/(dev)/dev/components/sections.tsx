"use client";

import { Inbox, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Button,
  CommandPalette,
  ConfirmDialog,
  Dialog,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  InfoTip,
  PageHeader,
  Sheet,
  Tooltip,
} from "@/components/ui";

import { Group, Showcase, Variant, Wrap } from "./parts";

export function ActionsSection() {
  const variants = ["primary", "secondary", "ghost", "danger"] as const;
  const [palette, setPalette] = useState(false);
  return (
    <Group id="actions">
      <Showcase id="button">
        {variants.map((variant) => (
          <Variant key={variant} label={variant}>
            <Wrap>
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
            </Wrap>
          </Variant>
        ))}
      </Showcase>
      <Showcase id="icon-button">
        <Variant label="Normal">
          <Wrap>
            <IconButton label="Add" variant="default">
              <Plus />
            </IconButton>
            <IconButton label="Delete" variant="filled">
              <Trash2 />
            </IconButton>
          </Wrap>
        </Variant>
        <Variant label="Disabled">
          <Wrap>
            <IconButton label="Delete (disabled)" variant="ghost" disabled>
              <Trash2 />
            </IconButton>
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="menu">
        <Variant label="Row actions">
          <Wrap>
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
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="palette">
        <Variant label="Opens on click">
          <Wrap>
            <Button
              variant="secondary"
              onClick={() => {
                setPalette(true);
              }}
            >
              <Search aria-hidden="true" />
              Open the palette
            </Button>
          </Wrap>
        </Variant>
      </Showcase>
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
    </Group>
  );
}

export function LayersSection() {
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [checked, setChecked] = useState(true);
  const [view, setView] = useState("list");
  return (
    <Group id="layers">
      <Showcase id="dialog">
        <Variant label="Dialog">
          <Wrap>
            <Button
              variant="secondary"
              onClick={() => {
                setDialog(true);
              }}
            >
              Open dialog
            </Button>
          </Wrap>
        </Variant>
        <Variant label="Confirmation">
          <Wrap>
            <Button
              variant="danger"
              onClick={() => {
                setConfirm(true);
              }}
            >
              Open confirmation
            </Button>
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="sheet">
        <Variant label="Side panel">
          <Wrap>
            <Button
              variant="secondary"
              onClick={() => {
                setSheet(true);
              }}
            >
              Open side panel
            </Button>
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="dropdown">
        <Variant label="Checks and radios">
          <Wrap>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary">View options</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Show</DropdownMenuLabel>
                <DropdownMenuCheckboxItem checked={checked} onCheckedChange={setChecked}>
                  Archived
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={view} onValueChange={setView}>
                  <DropdownMenuRadioItem value="list">As a list</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="grid">As a grid</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="tooltip">
        <Variant label="On hover or focus">
          <Wrap>
            <Tooltip content="A short label">
              <Button variant="secondary">Hover me</Button>
            </Tooltip>
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="info-tip">
        <Variant label="Help bubble">
          <Wrap>
            <span className="text-sm">Reference code</span>
            <InfoTip
              label="More about the reference code"
              help="Shown to support when something fails."
              example="REF-1234"
              exampleLabel="Example"
            />
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="page-header">
        <Variant label="With description and action" full>
          <PageHeader
            title="Users"
            description="People who can sign in."
            actions={<Button variant="primary">Invite</Button>}
          />
        </Variant>
      </Showcase>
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
    </Group>
  );
}
