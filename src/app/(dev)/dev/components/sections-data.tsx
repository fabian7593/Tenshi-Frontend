"use client";

import { useState } from "react";
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  DataTable,
  DropdownMenuItem,
  Field,
  Input,
  OtpInput,
  PasswordChecklist,
  PasswordInput,
  Select,
  Switch,
  Textarea,
  type DataColumn,
} from "@/components/ui";
import { parseTableState, type TableSpec } from "@/lib/table";

import { Row, Section } from "./parts";
import { DataMore, FormsMore } from "./sections-more";

interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
}
const people: Person[] = [
  { id: "1", name: "Ana Rojas", email: "ana@example.com", role: "Admin" },
  { id: "2", name: "Beto Mora", email: "beto@example.com", role: "Client" },
  { id: "3", name: "Cleo Vega", email: "cleo@example.com", role: "Client" },
];
const tableSpec: TableSpec = { sorts: ["name", "role"], filters: ["role"] };
const columns: DataColumn<Person>[] = [
  { id: "name", header: "Name", sortKey: "name", fixed: true, card: "title", cell: (r) => r.name },
  { id: "email", header: "Email", priority: 2, cell: (r) => r.email },
  { id: "role", header: "Role", sortKey: "role", priority: 3, cell: (r) => r.role },
];

export function FormsSection() {
  const [on, setOn] = useState(true);
  const [kind, setKind] = useState("general");
  const [password, setPassword] = useState("");
  return (
    <Section id="forms" title="Forms">
      <div className="grid max-w-xl grid-cols-1 gap-5">
        <Field label="Default" hint="Help under the control">
          {(control) => <Input {...control} placeholder="Type here" />}
        </Field>
        <Field
          label="With info-tip"
          help="Says what the field means, in a few words."
          example="welcome_user"
          helpLabel="More about With info-tip"
          exampleLabel="Example"
        >
          {(control) => <Input {...control} defaultValue="welcome_user" />}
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
        <Field label="Select">
          {(control) => (
            <Select
              id={control.id}
              label="Select"
              value={kind}
              onValueChange={setKind}
              options={[
                { value: "general", label: "General" },
                { value: "system", label: "System" },
              ]}
            />
          )}
        </Field>
        <Field label="Password">
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
            />
          )}
        </Field>
        <PasswordChecklist password={password} />
        <OtpInput name="code" label="Verification code" />
      </div>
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
      <FormsMore />
    </Section>
  );
}

export function DataSection() {
  return (
    <Section id="data" title="Data">
      <DataTable<Person>
        label="People"
        rows={people}
        total={48}
        state={parseTableState({ page: "2", size: "10" }, tableSpec)}
        spec={tableSpec}
        rowId={(row) => row.id}
        rowLabel={(row) => row.name}
        columns={columns}
        searchPlaceholder="Search people"
        empty={{ title: "No people yet", description: "Create the first one." }}
        rowActions={() => <DropdownMenuItem>Open</DropdownMenuItem>}
      />
      <Row label="badge">
        {(["neutral", "success", "warning", "danger"] as const).map((tone) => (
          <Badge key={tone} tone={tone}>
            {tone}
          </Badge>
        ))}
      </Row>
      <Row label="avatar">
        <Avatar name="Ana Rojas" />
        <Avatar name="Beto" />
      </Row>
      <Card>
        <CardHeader>
          <CardTitle>Card</CardTitle>
        </CardHeader>
        <CardContent>Content of a card.</CardContent>
      </Card>
      <DataMore />
    </Section>
  );
}
