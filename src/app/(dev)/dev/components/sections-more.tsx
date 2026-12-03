"use client";

import { useState } from "react";
import {
  Accordion,
  Banner,
  Chips,
  ChipsInput,
  Combobox,
  CopyField,
  DatePicker,
  DescriptionList,
  Field,
  FileUpload,
  NumberField,
  Progress,
  RadioGroup,
  StatCard,
  Tabs,
  type UploadItem,
} from "@/components/ui";

import { Row } from "./parts";

const COUNTRIES = [
  { value: "cr", label: "Costa Rica" },
  { value: "pe", label: "Peru" },
  { value: "mx", label: "Mexico" },
  { value: "co", label: "Colombia" },
];

/** New form controls of the page: radio, combobox, date, number and money, tags, files, copy. */
export function FormsMore() {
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
    <>
      <h3 className="text-base font-semibold">Radio group</h3>
      <Row label="radio">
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
      </Row>
      <h3 className="text-base font-semibold">Combobox, date, number and money</h3>
      <div className="grid max-w-3xl gap-5 sm:grid-cols-2">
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
        <Field label="Due date">
          {(control) => <DatePicker {...control} value={date} onValueChange={setDate} />}
        </Field>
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
        <Field label="Quantity" error={qty === null ? "Enter a number" : undefined}>
          {(control) => (
            <NumberField {...control} value={qty} onValueChange={setQty} locale="es" min={0} />
          )}
        </Field>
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
      </div>
      <h3 className="text-base font-semibold">Upload files</h3>
      <div className="max-w-xl">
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
      </div>
      <h3 className="text-base font-semibold">Copy field</h3>
      <div className="max-w-xl">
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
      </div>
    </>
  );
}

/** Data: stat cards, description list, chips. */
export function DataMore() {
  const [chips, setChips] = useState(["alpha", "beta", "gamma"]);
  return (
    <>
      <h3 className="text-base font-semibold">Stat card</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Revenue"
          value="$12,400"
          delta={12.5}
          deltaText="+12.5%"
          deltaLabel="Up"
          caption="vs last month"
        />
        <StatCard
          label="Errors"
          value="38"
          delta={-8}
          deltaText="-8%"
          deltaLabel="Down"
          lowerIsBetter
          caption="vs last month"
        />
        <StatCard
          label="Churn"
          value="2.1%"
          delta={3}
          deltaText="+3%"
          deltaLabel="Up"
          lowerIsBetter
        />
      </div>
      <h3 className="text-base font-semibold">Description list</h3>
      <div className="max-w-2xl">
        <DescriptionList
          items={[
            { label: "Name", value: "Ana Rojas" },
            { label: "Email", value: "ana@example.com" },
            { label: "Plan", value: "Pro" },
          ]}
        />
      </div>
      <h3 className="text-base font-semibold">Chips</h3>
      <Chips
        items={chips}
        removeLabel={(item) => `Remove ${item}`}
        onRemove={(item) => {
          setChips((current) => current.filter((other) => other !== item));
        }}
      />
    </>
  );
}

/** Feedback: page banner and progress. */
export function FeedbackMore() {
  return (
    <>
      <h3 className="text-base font-semibold">Page banner</h3>
      <div className="flex flex-col gap-3">
        <Banner tone="info" closeLabel="Dismiss banner">
          Scheduled maintenance on Sunday at 02:00.
        </Banner>
        <Banner tone="warning">Your trial ends in 3 days.</Banner>
      </div>
      <h3 className="text-base font-semibold">Progress</h3>
      <div className="flex max-w-xl flex-col gap-3">
        <Progress label="Upload" value={65} showValue />
        <Progress label="Done" value={100} tone="success" showValue />
        <Progress label="Failed" value={30} tone="danger" showValue />
        <Progress label="Working" value={null} />
      </div>
    </>
  );
}

/** Navigation: content tabs and accordion. */
export function NavigationMore() {
  return (
    <>
      <h3 className="text-base font-semibold">Content tabs</h3>
      <Tabs
        label="Account sections"
        items={[
          { value: "a", label: "Overview", content: <p className="text-sm">Overview content.</p> },
          { value: "b", label: "Billing", content: <p className="text-sm">Billing content.</p> },
          { value: "c", label: "Disabled", content: null, disabled: true },
        ]}
      />
      <h3 className="text-base font-semibold">Accordion</h3>
      <div className="max-w-2xl">
        <Accordion
          defaultOpen={["a"]}
          items={[
            { value: "a", title: "What is included?", content: "Everything in the plan." },
            { value: "b", title: "Can I cancel?", content: "Yes, at any time." },
            { value: "c", title: "Disabled item", content: "Never shown", disabled: true },
          ]}
        />
      </div>
    </>
  );
}
