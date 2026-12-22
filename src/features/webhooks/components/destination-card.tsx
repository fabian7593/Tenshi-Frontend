"use client";

import { History, KeyRound, MoreVertical, Pencil, Send, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  CardContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  InlineAlert,
  Switch,
} from "@/components/ui";
import {
  ALL_EVENTS,
  destinationName,
  healthOf,
  hostOf,
  type CatalogEvent,
  type DestinationView,
} from "../rules";
import { useWebhookText } from "../use-webhook-text";

const TONES = {
  working: "success",
  untested: "neutral",
  last_failed: "warning",
  failing: "warning",
  paused: "neutral",
  paused_by_itself: "danger",
} as const;

/** One destination: its name and site, its state in words, what it receives, its switch and its menu. */
export function DestinationCard({
  destination,
  events,
  pending,
  onTurn,
  onDeliveries,
  onTest,
  onEdit,
  onSecret,
  onDelete,
}: {
  destination: DestinationView;
  events: readonly CatalogEvent[];
  pending: boolean;
  onTurn: (active: boolean) => void;
  onDeliveries: () => void;
  onTest: () => void;
  onEdit: () => void;
  onSecret: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("webhooks.card");
  const text = useWebhookText(events);
  const name = destinationName(destination);
  const health = healthOf(destination);
  const all = destination.events.includes(ALL_EVENTS);
  const titles = all ? [] : destination.events.map(text.eventTitle);
  return (
    <Card className="flex w-full flex-col" data-testid={`webhook-destination-${destination.id}`}>
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">{name}</h2>
            <p className="m-0 text-sm text-muted [overflow-wrap:anywhere]">
              {hostOf(destination.url)}
            </p>
          </div>
          <Switch
            checked={destination.active}
            label={t("receives", { name })}
            disabled={pending}
            onCheckedChange={onTurn}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label={t("options", { name })}
                variant="ghost"
                className="-mt-1.5 -me-2"
                data-testid={`webhook-destination-${destination.id}-more`}
              >
                <MoreVertical aria-hidden />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onTest}>
                <Send aria-hidden />
                {t("test")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil aria-hidden />
                {t("edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onSecret}>
                <KeyRound aria-hidden />
                {t("secret")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDelete}>
                <Trash2 aria-hidden />
                {t("delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={TONES[health]} data-testid="webhook-state">
            {text.state(destination)}
          </Badge>
          <Badge title={titles.join(", ")}>
            {all ? t("allEvents") : t("events", { count: destination.events.length })}
          </Badge>
        </div>
        {destination.state === "paused_by_itself" ? (
          <InlineAlert tone="danger">
            {t("pausedByItself", { count: destination.failures })}
          </InlineAlert>
        ) : health === "failing" ? (
          <InlineAlert tone="warning">{t("failingHelp")}</InlineAlert>
        ) : health === "untested" || health === "last_failed" ? (
          <p className="m-0 text-sm text-muted">
            {t(health === "untested" ? "untestedHelp" : "lastFailedHelp")}
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          {destination.active ? null : (
            <Button
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                onTurn(true);
              }}
            >
              {t("resume")}
            </Button>
          )}
          {health === "working" || health === "paused" ? null : (
            <Button size="sm" variant="secondary" onClick={onTest}>
              <Send aria-hidden />
              {t("test")}
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={onDeliveries}
            data-testid={`webhook-destination-${destination.id}-deliveries`}
          >
            <History aria-hidden />
            {t("deliveries")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
