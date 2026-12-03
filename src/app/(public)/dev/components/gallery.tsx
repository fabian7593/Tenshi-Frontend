"use client";

import { Inbox, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  InlineAlert,
  Input,
  Skeleton,
  Switch,
  Textarea,
} from "@/components/ui";

/* Development page: the texts are fixed English labels for the people who build the UI. It is not a product screen. */

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t border-border pt-6">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-40 shrink-0 text-[13px] text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

/** Every component in every state that can be shown at rest; hover, pressed and focus are real: use the pointer or Tab. */
export function Gallery() {
  const [on, setOn] = useState(true);
  const variants = ["primary", "secondary", "ghost", "danger"] as const;
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Components</h1>
        <p className="text-muted">
          Hover, press and Tab onto any control to see those states. Toggle the theme with the
          system setting.
        </p>
      </header>

      <Section id="buttons" title="Button">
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
      </Section>

      <Section id="fields" title="Fields">
        <Field label="Default" hint="Help under the control">
          {(control) => <Input {...control} placeholder="Type here" />}
        </Field>
        <Field label="Disabled">
          {(control) => <Input {...control} disabled defaultValue="Not editable" />}
        </Field>
        <Field label="Error" error="This value is not valid">
          {(control) => <Input {...control} defaultValue="bad value" />}
        </Field>
        <Field label="Text area">
          {(control) => <Textarea {...control} defaultValue="Some text" />}
        </Field>
      </Section>

      <Section id="choices" title="Switch and checkbox">
        <Row label="switch">
          <Switch checked={on} onCheckedChange={setOn} label="Enabled" />
          <Switch checked={false} onCheckedChange={() => undefined} label="Off" />
          <Switch checked disabled onCheckedChange={() => undefined} label="Disabled" />
        </Row>
        <Row label="checkbox">
          <Checkbox label="Unchecked" />
          <Checkbox label="Checked" defaultChecked />
          <Checkbox label="Disabled" disabled />
        </Row>
      </Section>

      <Section id="badges" title="Badge and alert">
        <Row label="badge">
          {(["neutral", "success", "warning", "danger"] as const).map((tone) => (
            <Badge key={tone} tone={tone}>
              {tone}
            </Badge>
          ))}
        </Row>
        {(["info", "success", "warning", "danger"] as const).map((tone) => (
          <InlineAlert key={tone} tone={tone}>
            Alert {tone}
          </InlineAlert>
        ))}
      </Section>

      <Section id="states" title="Loading, empty and error">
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
      </Section>
    </div>
  );
}
