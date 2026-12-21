"use client";

import { Server } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Accordion,
  Badge,
  Button,
  ConfirmDialog,
  DescriptionList,
  EmptyState,
  Switch,
  toast,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { removeServerAction, syncServerAction, turnServerAction } from "../actions/mcp";
import { toolCountOf, type ServerView } from "../rules";
import { ServerSheet } from "./server-sheet";
import { ToolsSheet } from "./tools-sheet";

/** One server: what it is for, how many tools reach the agents, and what may be done with it. */
function ServerCard({
  server,
  busy,
  onCheck,
  onChoose,
  onEdit,
  onTurn,
  onRemove,
}: {
  server: ServerView;
  busy: boolean;
  onCheck: () => void;
  onChoose: () => void;
  onEdit: () => void;
  onTurn: (active: boolean) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("mcp.tools");
  const format = useFormatter();
  const count = toolCountOf(server);
  const firstTool = server.tools[0]?.name ?? "search";
  return (
    <li
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
      data-testid={`mcp-server-${server.name}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {server.name}
            <Badge tone={server.active ? "success" : "neutral"}>
              {server.active ? t("on") : t("off")}
            </Badge>
          </span>
          {server.description === null ? null : (
            <span className="text-sm text-muted">{server.description}</span>
          )}
          <span className="text-[13px] text-muted" data-testid="mcp-server-count">
            {server.syncedAt === null
              ? t("neverChecked")
              : t("count", { allowed: count.allowed, offered: count.offered })}
          </span>
          {server.syncedAt === null ? null : (
            <span className="text-[13px] text-muted">
              {t("checkedAt", {
                when: format.dateTime(new Date(server.syncedAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              })}
            </span>
          )}
        </div>
        <Switch
          checked={server.active}
          disabled={busy}
          label={t("activeOf", { name: server.name })}
          onCheckedChange={onTurn}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" onClick={onChoose} disabled={busy}>
          {t("choose")}
        </Button>
        <Button variant="secondary" size="sm" onClick={onCheck} loading={busy}>
          {t("check")}
        </Button>
        <Button variant="secondary" size="sm" onClick={onEdit} disabled={busy}>
          {t("edit")}
        </Button>
        <Button variant="ghost" size="sm" onClick={onRemove} disabled={busy}>
          {t("remove")}
        </Button>
      </div>
      <Accordion
        headingLevel={3}
        items={[
          {
            value: "technical",
            title: t("technical"),
            content: (
              <DescriptionList
                items={[
                  { label: t("address"), value: <span className="break-all">{server.url}</span> },
                  { label: t("agentsSee"), value: `${server.name}__${firstTool}` },
                  {
                    label: t("keyLabel"),
                    value:
                      server.authType === "header" && server.authHeader !== null
                        ? t("keyIn", { header: server.authHeader })
                        : t(`keyTypes.${server.authType}`),
                  },
                  { label: t("waits"), value: t("seconds", { count: server.timeoutMs / 1000 }) },
                ]}
              />
            ),
          },
        ]}
      />
    </li>
  );
}

/**
 * "AI tools" of the platform (spec 130, 5.8 d15), for the super admin: the external MCP servers whose tools the agents
 * of the app may call. Add one, check its tools, choose which ones (and which ask a person first), turn it off, remove
 * it. Only what is chosen and checked reaches the agents.
 */
export function AiTools({ servers }: { servers: readonly ServerView[] }) {
  const t = useTranslations("mcp.tools");
  const errors = useErrorText();
  const router = useRouter();
  const [editing, setEditing] = useState<ServerView | "new" | null>(null);
  const [choosing, setChoosing] = useState<ServerView | null>(null);
  const [removing, setRemoving] = useState<ServerView | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (id: number, work: () => Promise<void>) => {
    setBusy(id);
    startTransition(async () => {
      await work();
      setBusy(null);
      router.refresh();
    });
  };
  const failed = (view: ErrorView) => {
    toast({
      title: view.kind === "unavailable" ? t("notReached") : errors.text(view),
      tone: "danger",
    });
  };

  const addButton = (
    <Button
      variant="primary"
      onClick={() => {
        setEditing("new");
      }}
      data-testid="mcp-add-server"
    >
      {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {servers.length === 0 ? (
        <EmptyState
          icon={Server}
          title={t("empty.title")}
          description={t("empty.description")}
          action={addButton}
        />
      ) : (
        <>
          <div className="flex justify-end">{addButton}</div>
          <ul aria-label={t("listLabel")} className="m-0 flex list-none flex-col gap-3 p-0">
            {servers.map((server) => (
              <ServerCard
                key={server.id}
                server={server}
                busy={busy === server.id && pending}
                onChoose={() => {
                  setChoosing(server);
                }}
                onEdit={() => {
                  setEditing(server);
                }}
                onRemove={() => {
                  setRemoving(server);
                }}
                onCheck={() => {
                  run(server.id, async () => {
                    const answer = await syncServerAction(server.id);
                    if (answer.ok === true) toast({ title: t("checked"), tone: "success" });
                    else failed(answer.view);
                  });
                }}
                onTurn={(active) => {
                  run(server.id, async () => {
                    const answer = await turnServerAction(server.id, active);
                    if (answer.ok !== true) failed(answer.view);
                  });
                }}
              />
            ))}
          </ul>
        </>
      )}
      {editing === null ? null : (
        <ServerSheet
          key={editing === "new" ? "new" : editing.id}
          open
          server={editing === "new" ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
          onSaved={(server, checked) => {
            setEditing(null);
            router.refresh();
            if (checked) {
              toast({ title: t("savedChoose"), tone: "success" });
              setChoosing(server);
            } else {
              toast({ title: t("savedNotReached"), tone: "danger" });
            }
          }}
        />
      )}
      {choosing === null ? null : (
        <ToolsSheet
          key={choosing.id}
          server={choosing}
          onClose={() => {
            setChoosing(null);
          }}
          onSaved={() => {
            setChoosing(null);
            toast({ title: t("toolsSaved"), tone: "success" });
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={t("removeTitle", { name: removing?.name ?? "" })}
        description={t("removeBody")}
        confirmLabel={t("remove")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={() => {
          const server = removing;
          if (server === null) return;
          startTransition(async () => {
            const answer = await removeServerAction(server.id);
            setRemoving(null);
            if (answer.ok === true) {
              toast({ title: t("removed", { name: server.name }), tone: "success" });
              router.refresh();
            } else {
              failed(answer.view);
            }
          });
        }}
      />
    </div>
  );
}
