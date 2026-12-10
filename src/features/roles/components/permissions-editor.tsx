"use client";

import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useMemo, useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  InlineAlert,
  Select,
} from "@/components/ui";
import { savePermissionsAction } from "../actions/roles";
import type { Grant, PermissionInfo } from "../dal/roles";

type Chosen = ReadonlyMap<string, "all" | "own">;

/** Permissions of a role grouped by module. Only the modules that are on are listed. */
export function PermissionsEditor({
  roleCode,
  catalog,
  initial,
  modules,
  editable,
}: {
  roleCode: string;
  catalog: readonly PermissionInfo[];
  initial: readonly Grant[];
  /** Modules that are on, lowercase. */
  modules: readonly string[];
  editable: boolean;
}) {
  const t = useTranslations("roles.permissions");
  const errors = useErrorText();
  const shown = (key: string) =>
    catalog.some(
      (entry) => entry.key === key && (entry.module === "core" || modules.includes(entry.module)),
    );
  const [chosen, setChosen] = useState<Chosen>(
    () => new Map(initial.filter((item) => shown(item.key)).map((item) => [item.key, item.scope])),
  );
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const on = new Set(modules);
    const byModule = new Map<string, PermissionInfo[]>();
    for (const item of catalog) {
      if (item.module !== "core" && !on.has(item.module)) continue;
      byModule.set(item.module, [...(byModule.get(item.module) ?? []), item]);
    }
    return [...byModule.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [catalog, modules]);

  const toggle = (key: string, on: boolean, scope: "all" | "own" = "all") => {
    const next = new Map(chosen);
    if (on) next.set(key, scope);
    else next.delete(key);
    setChosen(next);
  };
  const save = () => {
    startTransition(async () => {
      // Permissions of modules that are off stay as they are: the editor does not show them, it does not remove them
      const hidden = initial.filter((item) => !shown(item.key));
      const list = [...hidden, ...[...chosen].map(([key, scope]) => ({ key, scope }))];
      const result = await savePermissionsAction(roleCode, list);
      setMessage(
        result.ok === true
          ? { tone: "success", text: t("saved") }
          : { tone: "danger", text: errors.orElse(result.backend, t("failed")) },
      );
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted">{t("body")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {message === null ? null : <InlineAlert tone={message.tone}>{message.text}</InlineAlert>}
        {groups.map(([module, items]) => {
          const all = items.every((item) => chosen.has(item.key));
          return (
            <section
              key={module}
              aria-label={module}
              className="flex flex-col gap-1 rounded-md border border-border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="m-0 text-sm font-semibold uppercase tracking-wide">{module}</h3>
                {editable ? (
                  <Checkbox
                    label={t("selectModule")}
                    checked={all}
                    onChange={(event) => {
                      const next = new Map(chosen);
                      for (const item of items) {
                        if (event.target.checked) next.set(item.key, next.get(item.key) ?? "all");
                        else next.delete(item.key);
                      }
                      setChosen(next);
                    }}
                  />
                ) : null}
              </div>
              <ul className="m-0 grid list-none grid-cols-1 gap-x-6 p-0 lg:grid-cols-2">
                {items.map((item) => (
                  <li key={item.key} className="flex flex-wrap items-center gap-2">
                    <Checkbox
                      label={item.name ?? <span className="font-mono text-[13px]">{item.key}</span>}
                      hint={
                        <>
                          {item.description === item.name ? null : item.description}
                          {item.name === null ? null : (
                            <span className="block font-mono text-xs">{item.key}</span>
                          )}
                        </>
                      }
                      checked={chosen.has(item.key)}
                      disabled={!editable}
                      onChange={(event) => {
                        toggle(item.key, event.target.checked);
                      }}
                    />
                    {item.isUi ? <Badge tone="violet">UI</Badge> : null}
                    {item.scoped && chosen.has(item.key) ? (
                      <div className="w-28">
                        <Select
                          label={t("scopeOf", { key: item.name ?? item.key })}
                          value={chosen.get(item.key) ?? "all"}
                          disabled={!editable}
                          onValueChange={(value) => {
                            toggle(item.key, true, value === "own" ? "own" : "all");
                          }}
                          options={[
                            { value: "all", label: t("scope.all") },
                            { value: "own", label: t("scope.own") },
                          ]}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {editable ? (
          <Button variant="primary" className="self-start" loading={pending} onClick={save}>
            {t("save")}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
