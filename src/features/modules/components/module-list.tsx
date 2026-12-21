import { useTranslations } from "next-intl";
import { Badge, InfoTip } from "@/components/ui";
import type { ModuleState } from "../dal/modules";

/** One module, ready to show: its texts are already in the language of the person. */
export interface ModuleView {
  name: string;
  title: string;
  body: string;
  state: ModuleState;
  core: boolean;
  /** The modules it needs, by their names on screen. */
  needs: string[];
  /** Off, and what it saved is still there. */
  keepsData: boolean;
  /** When it was turned on or off, already written as a date. */
  since: string | null;
}

const tones = {
  on: "success",
  needs_restart: "warning",
  off: "neutral",
  not_in_mode: "neutral",
} as const;

/** A section of the page (on, or off): a title with its (i) and one card per module. */
export function ModuleList({
  id,
  title,
  help,
  modules,
}: {
  id: string;
  title: string;
  help: string;
  modules: ModuleView[];
}) {
  const t = useTranslations("modules");
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id={id} className="m-0 text-base font-semibold text-text">
          {title}
        </h2>
        <InfoTip label={t("moreAbout", { name: title })} help={help} />
      </div>
      {modules.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t("none")}</p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
          {modules.map((module) => (
            <li
              key={module.name}
              data-module={module.name}
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="m-0 text-sm font-semibold text-text">{module.title}</h3>
                <span className="flex shrink-0 items-center gap-1">
                  <Badge tone={tones[module.state]}>{t(`states.${module.state}`)}</Badge>
                  {module.state === "needs_restart" || module.state === "not_in_mode" ? (
                    <InfoTip
                      label={t("moreAbout", { name: t(`states.${module.state}`) })}
                      help={t(`stateHelp.${module.state}`)}
                    />
                  ) : null}
                </span>
              </div>
              <p className="m-0 text-sm text-muted">{module.body}</p>
              <Facts module={module} />
              <details className="text-xs text-muted">
                <summary className="cursor-pointer select-none">{t("technical")}</summary>
                <p className="m-0 mt-1">
                  {t("configName")} <code className="font-mono">{module.name}</code>
                </p>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Facts({ module }: { module: ModuleView }) {
  const t = useTranslations("modules");
  const facts = [
    module.core ? t("facts.core") : null,
    module.needs.length > 0 ? t("facts.needs", { list: module.needs.join(", ") }) : null,
    module.since === null ? null : t("facts.since", { date: module.since }),
    module.keepsData ? t("facts.keepsData") : null,
  ].filter((fact): fact is string => fact !== null);
  if (facts.length === 0) return null;
  return <p className="m-0 text-xs text-muted">{facts.join(" · ")}</p>;
}
