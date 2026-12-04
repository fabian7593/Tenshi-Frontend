"use client";

import { Inbox } from "lucide-react";
import {
  Avatar,
  Badge,
  Banner,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  DescriptionList,
  DropdownMenuItem,
  EmptyState,
  ErrorState,
  HScroll,
  InlineAlert,
  Progress,
  Skeleton,
  StatCard,
  toast,
  VScroll,
  type DataColumn,
} from "@/components/ui";
import { parseTableState, type TableSpec } from "@/lib/table";

import { Group, Showcase, Variant, Wrap } from "./parts";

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

export function DataSection() {
  return (
    <Group id="data">
      <Showcase id="table">
        <Variant label="With search, sort and pages" full>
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
        </Variant>
      </Showcase>
      <Showcase id="stat">
        <Variant label="Up (good)">
          <StatCard
            label="Revenue"
            value="$12,400"
            delta={12.5}
            deltaText="+12.5%"
            deltaLabel="Up"
            caption="vs last month"
          />
        </Variant>
        <Variant label="Down, lower is better">
          <StatCard
            label="Errors"
            value="38"
            delta={-8}
            deltaText="-8%"
            deltaLabel="Down"
            lowerIsBetter
            caption="vs last month"
          />
        </Variant>
        <Variant label="Up, lower is better (bad)">
          <StatCard
            label="Churn"
            value="2.1%"
            delta={3}
            deltaText="+3%"
            deltaLabel="Up"
            lowerIsBetter
          />
        </Variant>
        <Variant label="No change (neutral)">
          <StatCard
            label="Signups"
            value="310"
            delta={0}
            deltaText="0%"
            deltaLabel="No change"
            caption="vs last month"
          />
        </Variant>
      </Showcase>
      <Showcase id="description-list">
        <Variant label="Normal" narrow>
          <DescriptionList
            items={[
              { label: "Name", value: "Ana Rojas" },
              { label: "Email", value: "ana@example.com" },
              { label: "Plan", value: "Pro" },
            ]}
          />
        </Variant>
      </Showcase>
      <Showcase id="badge">
        <Variant label="Tones">
          <Wrap>
            {(["neutral", "success", "warning", "danger"] as const).map((tone) => (
              <Badge key={tone} tone={tone}>
                {tone}
              </Badge>
            ))}
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="avatar">
        <Variant label="Initials">
          <Wrap>
            <Avatar name="Ana Rojas" />
            <Avatar name="Beto" />
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="card">
        <Variant label="Normal">
          <Card>
            <CardHeader>
              <CardTitle>Card</CardTitle>
            </CardHeader>
            <CardContent>Content of a card.</CardContent>
          </Card>
        </Variant>
      </Showcase>
      <Showcase id="scroll">
        <Variant label="Horizontal">
          <HScroll label="Wide content">
            <div className="flex w-max gap-2">
              {Array.from({ length: 12 }, (_, index) => (
                <Badge key={index} tone="neutral">
                  Item {index + 1}
                </Badge>
              ))}
            </div>
          </HScroll>
        </Variant>
        <Variant label="Vertical">
          <VScroll label="Tall content" className="max-h-24">
            <ul className="m-0 list-none p-0 text-sm">
              {Array.from({ length: 10 }, (_, index) => (
                <li key={index}>Line {index + 1}</li>
              ))}
            </ul>
          </VScroll>
        </Variant>
      </Showcase>
    </Group>
  );
}

export function FeedbackSection() {
  return (
    <Group id="feedback">
      <Showcase id="alert">
        {(["info", "success", "warning", "danger"] as const).map((tone) => (
          <Variant key={tone} label={tone}>
            <InlineAlert tone={tone}>Alert {tone}</InlineAlert>
          </Variant>
        ))}
      </Showcase>
      <Showcase id="banner">
        <Variant label="Info, can be dismissed">
          <Banner tone="info" closeLabel="Dismiss banner">
            Scheduled maintenance on Sunday at 02:00.
          </Banner>
        </Variant>
        <Variant label="Warning">
          <Banner tone="warning">Your trial ends in 3 days.</Banner>
        </Variant>
      </Showcase>
      <Showcase id="toast">
        <Variant label="Opens on click">
          <Wrap>
            <Button
              variant="secondary"
              onClick={() => {
                toast({ title: "Saved", description: "The change was saved.", tone: "success" });
              }}
            >
              Show a toast
            </Button>
          </Wrap>
        </Variant>
      </Showcase>
      <Showcase id="progress">
        <Variant label="In progress">
          <Progress label="Upload" value={65} showValue />
        </Variant>
        <Variant label="Done">
          <Progress label="Done" value={100} tone="success" showValue />
        </Variant>
        <Variant label="Failed">
          <Progress label="Failed" value={30} tone="danger" showValue />
        </Variant>
        <Variant label="Unknown length">
          <Progress label="Working" value={null} />
        </Variant>
      </Showcase>
      <Showcase id="skeleton">
        <Variant label="Loading">
          <div className="flex flex-col gap-2" role="group" aria-label="Loading">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-10 w-full" />
          </div>
        </Variant>
      </Showcase>
      <Showcase id="empty">
        <Variant label="With an action">
          <EmptyState
            icon={Inbox}
            title="Nothing here yet"
            description="Nothing matches these filters."
            action={<Button variant="primary">Add one</Button>}
          />
        </Variant>
      </Showcase>
      <Showcase id="error">
        <Variant label="With a reference">
          <ErrorState
            title="Something went wrong"
            description="Try again in a moment."
            reference="REF-1234"
            referenceLabel="Reference"
          />
        </Variant>
      </Showcase>
    </Group>
  );
}
