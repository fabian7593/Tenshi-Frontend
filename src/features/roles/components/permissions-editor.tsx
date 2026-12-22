"use client";

import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useMemo, useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Fold,
  InlineAlert,
  Select,
} from "@/components/ui";
import { savePermissionsAction } from "../actions/roles";
import type { Grant, PermissionInfo } from "../dal/roles";

type Chosen = ReadonlyMap<string, "all" | "own">;
type Area = PermissionInfo["area"];

/** A module as a person would read it when it has no text of its own: `invoice_lines` becomes "Invoice lines". */
const humanize = (module: string): string => {
  const words = module.replace(/[_.:-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/**
 * Permissions of a role grouped by module, each group folded with its count. Only the modules that are on are listed.
 * With companies, what reaches the whole platform and what works inside a company go apart: a role of the platform
 * needs the first, the roles of the people of a company the second.
 */
export function PermissionsEditor({
  roleCode,
  catalog,
  initial,
  modules,
  editable,
  held,
  first = "platform",
  companies = false,
}: {
  roleCode: string;
  catalog: readonly PermissionInfo[];
  initial: readonly Grant[];
  /** Modules that are on, lowercase. */
  modules: readonly string[];
  editable: boolean;
  /** What the person has, by key: nobody gives a permission they do not have. `null`: the super admin, who has all. */
  held?: Readonly<Record<string, "all" | "own">> | null;
  /** Which part goes first and open. */
  first?: Area;
  companies?: boolean;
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
  const moduleName = (module: string) =>
    t.has(`modules.${module}`) ? t(`modules.${module}`) : humanize(module);

  const groups = useMemo(() => {
    const on = new Set(modules);
    const byGroup = new Map<string, { area: Area; module: string; items: PermissionInfo[] }>();
    for (const item of catalog) {
      if (item.module !== "core" && !on.has(item.module)) continue;
      const area = companies ? item.area : "platform";
      const group = byGroup.get(`${area}:${item.module}`) ?? {
        area,
        module: item.module,
        items: [],
      };
      byGroup.set(`${area}:${item.module}`, { ...group, items: [...group.items, item] });
    }
    return [...byGroup.values()];
  }, [catalog, modules, companies]);

  /** Nobody gives what they do not have; what the role already has can always be taken away. */
  const canGive = (key: string) => held === undefined || held === null || held[key] !== undefined;
  const canGiveAll = (key: string) => held === undefined || held === null || held[key] === "all";

  const toggle = (key: string, on: boolean, scope: "all" | "own" = "all") => {
    const next = new Map(chosen);
    if (on) next.set(key, scope === "all" && !canGiveAll(key) ? "own" : scope);
    else next.delete(key);
    setChosen(next);
  };
  const toggleGroup = (items: readonly PermissionInfo[], on: boolean) => {
    const next = new Map(chosen);
    for (const item of items) {
      if (!on) next.delete(item.key);
      else if (canGive(item.key) && !next.has(item.key))
        next.set(item.key, canGiveAll(item.key) ? "all" : "own");
    }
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

  const areas: Area[] =
    first === "platform" ? ["platform", "organization"] : ["organization", "platform"];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted">{t(editable ? "body" : "bodyReadOnly")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {areas.map((area) => {
          const inArea = groups
            .filter((group) => group.area === area)
            .sort((a, b) => moduleName(a.module).localeCompare(moduleName(b.module)));
          if (inArea.length === 0) return null;
          return (
            <div key={area} className="flex flex-col gap-3">
              {companies ? (
                <div className="flex flex-col gap-0.5">
                  <h3 className="m-0 text-[15px] font-semibold">{t(`area.${area}`)}</h3>
                  <p className="m-0 text-[13px] text-muted">{t(`areaHint.${area}`)}</p>
                </div>
              ) : null}
              <div className="grid items-start gap-3 lg:grid-cols-2">
                {inArea.map(({ module, items }) => {
                  const on = items.filter((item) => chosen.has(item.key)).length;
                  const name = moduleName(module);
                  return (
                    <Fold
                      key={module}
                      title={name}
                      aside={
                        <span className="text-[13px] font-normal text-muted">
                          {t("count", { on, total: items.length })}
                        </span>
                      }
                    >
                      <section aria-label={name} className="flex flex-col gap-1">
                        {editable ? (
                          <Checkbox
                            label={t("selectModule")}
                            checked={on === items.length}
                            disabled={!items.some((item) => canGive(item.key))}
                            onChange={(event) => {
                              toggleGroup(items, event.target.checked);
                            }}
                          />
                        ) : null}
                        <ul className="m-0 flex list-none flex-col p-0">
                          {items.map((item) => {
                            const checked = chosen.has(item.key);
                            const locked = editable && !checked && !canGive(item.key);
                            const label = item.name ?? item.key;
                            const hint = [
                              item.description === label ? "" : item.description,
                              locked ? t("notYours") : "",
                            ]
                              .filter((part) => part !== "")
                              .join(" ");
                            return (
                              <li key={item.key} className="flex flex-col gap-1.5 pb-2">
                                <Checkbox
                                  label={label}
                                  hint={hint === "" ? undefined : hint}
                                  checked={checked}
                                  disabled={!editable || locked}
                                  onChange={(event) => {
                                    toggle(item.key, event.target.checked);
                                  }}
                                />
                                {item.scoped && checked ? (
                                  <div className="ms-8 max-w-56">
                                    <Select
                                      label={t("scopeOf", { name: label })}
                                      value={chosen.get(item.key) ?? "all"}
                                      disabled={!editable}
                                      onValueChange={(value) => {
                                        toggle(item.key, true, value === "own" ? "own" : "all");
                                      }}
                                      options={(canGiveAll(item.key) ||
                                      chosen.get(item.key) === "all"
                                        ? (["all", "own"] as const)
                                        : (["own"] as const)
                                      ).map((value) => ({ value, label: t(`scope.${value}`) }))}
                                    />
                                  </div>
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    </Fold>
                  );
                })}
              </div>
            </div>
          );
        })}
        {editable ? (
          <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-border bg-surface p-3 shadow-card max-md:bottom-20">
            {message === null ? null : (
              <InlineAlert tone={message.tone} className="min-w-0 flex-1">
                {message.text}
              </InlineAlert>
            )}
            <Button variant="primary" loading={pending} onClick={save}>
              {t("save")}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
