"use client";

import { useState } from "react";
import {
  Checkbox,
  ChipsInput,
  Combobox,
  CopyField,
  DatePicker,
  Field,
  FileUpload,
  Input,
  NumberField,
  OtpInput,
  PasswordChecklist,
  PasswordInput,
  RadioGroup,
  Select,
  Switch,
  Textarea,
  type UploadItem,
} from "@/components/ui";

import { Group, Showcase, Variant, Wrap } from "./parts";

const COUNTRIES = [
  { value: "cr", label: "Costa Rica" },
  { value: "pe", label: "Peru" },
  { value: "mx", label: "Mexico" },
  { value: "co", label: "Colombia" },
];

import { PhoneShowcase } from "./sections-phone";
import { QuantityShowcase, TranslationsShowcase } from "./sections-seats";

export function FormsSection() {
  const [on, setOn] = useState(true);
  const [kind, setKind] = useState("general");
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState("pro");
  const [country, setCountry] = useState("");
  const [date, setDate] = useState("");
  const [price, setPrice] = useState<number | null>(1234.5);
  const [qty, setQty] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>(["billing", "urgent"]);
  const [files, setFiles] = useState<UploadItem[]>([
    { id: "f1", name: "contract.pdf", size: 482_000, progress: 60 },
    { id: "f2", name: "photo.png", size: 2_100_000, error: "Upload failed. Try again." },
  ]);
  return (
    <Group id="forms">
      <Showcase id="field">
        <Variant label="Normal" narrow>
          <Field label="Default" hint="Help under the control">
            {(control) => <Input {...control} placeholder="Type here" />}
          </Field>
        </Variant>
        <Variant label="With info-tip" narrow>
          <Field
            label="With info-tip"
            help="Says what the field means, in a few words."
            example="welcome_user"
            helpLabel="More about With info-tip"
            exampleLabel="Example"
          >
            {(control) => <Input {...control} defaultValue="welcome_user" />}
          </Field>
        </Variant>
        <Variant label="Disabled" narrow>
          <Field label="Disabled">
            {(control) => <Input {...control} disabled defaultValue="Not editable" />}
          </Field>
        </Variant>
        <Variant label="Error" narrow>
          <Field label="Error" error="This value is not valid">
            {(control) => <Input {...control} defaultValue="bad value" />}
          </Field>
        </Variant>
      </Showcase>
      <Showcase id="textarea">
        <Variant label="Normal" narrow>
          <Field label="Text area">
            {(control) => <Textarea {...control} defaultValue="Some text" />}
          </Field>
        </Variant>
      </Showcase>
      <Showcase id="password">
        <Variant label="Normal" narrow>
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
        </Variant>
      </Showcase>
      <Showcase id="password-rules">
        <Variant label="Type in the field above" narrow>
          <PasswordChecklist password={password} />
        </Variant>
      </Showcase>
      <Showcase id="otp">
        <Variant label="Normal" narrow>
          <OtpInput name="code" label="Verification code" />
        </Variant>
      </Showcase>
      <Showcase id="select">
        <Variant label="Normal" narrow>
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
        </Variant>
      </Showcase>
      <Showcase id="combobox">
        <Variant label="Normal" narrow>
          <Field label="Country (combobox)" hint="Type to filter">
            {(control) => (
              <Combobox
                {...control}
                label="Country"
                value={country}
                onValueChange={setCountry}
                options={COUNTRIES}
                placeholder="Pick a country"
                searchPlaceholder="Search country"
                emptyText="No country matches"
              />
            )}
          </Field>
        </Variant>
        <Variant label="Disabled" narrow>
          <Field label="Disabled combobox">
            {(control) => (
              <Combobox
                {...control}
                label="Disabled"
                value="cr"
                onValueChange={() => undefined}
                options={COUNTRIES}
                searchPlaceholder="Search"
                emptyText="None"
                disabled
              />
            )}
          </Field>
        </Variant>
      </Showcase>
      <PhoneShowcase />
      <Showcase id="radio">
        <Variant label="Normal" narrow>
          <Field label="Plan" required>
            {(control) => (
              <RadioGroup
                {...control}
                label="Plan"
                value={plan}
                onValueChange={setPlan}
                options={[
                  { value: "free", label: "Free", hint: "For trying it out" },
                  { value: "pro", label: "Pro", hint: "For teams" },
                  { value: "legacy", label: "Legacy (disabled)", disabled: true },
                ]}
              />
            )}
          </Field>
        </Variant>
      </Showcase>
      <Showcase id="checkbox">
        <Variant label="Unchecked, checked, disabled">
          <Wrap>
            <Checkbox label="Unchecked" />
            <Checkbox label="Checked" defaultChecked />
            <Checkbox label="Disabled" disabled />
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="switch">
        <Variant label="On, off, disabled">
          <Wrap>
            <Switch checked={on} onCheckedChange={setOn} label="Enabled" />
            <Switch checked={false} onCheckedChange={() => undefined} label="Off" />
            <Switch checked disabled onCheckedChange={() => undefined} label="Disabled" />
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="chips">
        <Variant label="Normal" narrow>
          <Field label="Tags (chips input)" hint="Enter or comma adds a tag">
            {(control) => (
              <ChipsInput
                {...control}
                value={tags}
                onChange={setTags}
                removeLabel={(item) => `Remove ${item}`}
                placeholder="Add a tag"
              />
            )}
          </Field>
        </Variant>
      </Showcase>
      <Showcase id="date">
        <Variant label="Normal" narrow>
          <Field label="Due date">
            {(control) => <DatePicker {...control} value={date} onValueChange={setDate} />}
          </Field>
        </Variant>
      </Showcase>
      <Showcase id="number">
        <Variant label="Money" narrow>
          <Field label="Price (money)">
            {(control) => (
              <NumberField
                {...control}
                value={price}
                onValueChange={setPrice}
                locale="en"
                currency="USD"
                min={0}
              />
            )}
          </Field>
        </Variant>
        <Variant label="Error" narrow>
          <Field label="Quantity" error={qty === null ? "Enter a number" : undefined}>
            {(control) => (
              <NumberField {...control} value={qty} onValueChange={setQty} locale="es" min={0} />
            )}
          </Field>
        </Variant>
      </Showcase>
      <QuantityShowcase />
      <TranslationsShowcase />
      <Showcase id="upload">
        <Variant label="With progress and an error" narrow>
          <FileUpload
            prompt="Drag files here or choose"
            rules="PDF or PNG, up to 3 MB"
            accept=".pdf,image/png"
            maxBytes={3_000_000}
            items={files}
            onFiles={(added) => {
              setFiles((current) => [
                ...current,
                ...added.map((file) => ({
                  id: `${file.name}-${String(file.size)}`,
                  name: file.name,
                  size: file.size,
                  progress: 100,
                })),
              ]);
            }}
            onRemove={(id) => {
              setFiles((current) => current.filter((item) => item.id !== id));
            }}
            removeLabel={(name) => `Remove ${name}`}
            tooBigText={(name) => `${name} is bigger than 3 MB`}
            wrongTypeText={(name) => `${name} is not a PDF or PNG`}
            formatSize={(bytes) => `${(bytes / 1_000_000).toFixed(1)} MB`}
          />
        </Variant>
      </Showcase>
      <Showcase id="copy">
        <Variant label="Normal" narrow>
          <Field label="API key">
            {(control) => (
              <CopyField
                {...control}
                value="tk_test_51Hx9aBcDeF"
                copyLabel="Copy"
                copiedLabel="Copied"
              />
            )}
          </Field>
        </Variant>
      </Showcase>
    </Group>
  );
}
