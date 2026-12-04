"use client";

import { useState } from "react";
import { Accordion, Breadcrumb, Stepper, TabNav, Tabs } from "@/components/ui";

import { Group, Showcase, Variant } from "./parts";

export function NavigationSection() {
  const steps = [
    { id: "a", label: "Account" },
    { id: "b", label: "Security" },
    { id: "c", label: "Done" },
  ];
  const [tab, setTab] = useState("one");
  return (
    <Group id="navigation">
      <Showcase id="tabs">
        <Variant label="Simple tabs" full>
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
        </Variant>
        <Variant label="Content tabs, one disabled" full>
          <Tabs
            label="Account sections"
            items={[
              {
                value: "a",
                label: "Overview",
                content: <p className="text-sm">Overview content.</p>,
              },
              {
                value: "b",
                label: "Billing",
                content: <p className="text-sm">Billing content.</p>,
              },
              { value: "c", label: "Disabled", content: null, disabled: true },
            ]}
          />
        </Variant>
      </Showcase>
      <Showcase id="tab-nav">
        <Variant label="Links to pages" full>
          <TabNav
            label="Area pages"
            items={[
              { href: "/dev/components", label: "Overview", exact: true },
              { href: "/dev/components/other", label: "Settings" },
              { href: "/dev/components/more", label: "Members" },
            ]}
          />
        </Variant>
      </Showcase>
      <Showcase id="breadcrumb">
        <Variant label="Normal" full>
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
        </Variant>
      </Showcase>
      <Showcase id="stepper">
        <Variant label="Second step" full>
          <Stepper steps={steps} current={1} label="Steps" />
        </Variant>
      </Showcase>
      <Showcase id="accordion">
        <Variant label="One open, one disabled" narrow>
          <Accordion
            defaultOpen={["a"]}
            items={[
              { value: "a", title: "What is included?", content: "Everything in the plan." },
              { value: "b", title: "Can I cancel?", content: "Yes, at any time." },
              { value: "c", title: "Disabled item", content: "Never shown", disabled: true },
            ]}
          />
        </Variant>
      </Showcase>
    </Group>
  );
}
