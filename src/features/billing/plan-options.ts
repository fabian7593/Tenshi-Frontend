import { isAiCredit, isAiFeature, isAiLimit } from "./plan-ai";
import { humanize, metricBase, type LimitPeriod, type PlanNames } from "./plan-rules";

/**
 * What a plan can include, by name (`GET /plan/options` of the backend): the modules that are on declare their features,
 * their limits and their kinds of credits, so the editor shows a list and nobody types a code by heart. What a plan already
 * has and nobody declares is kept, apart ("of your app"). Pure.
 */

interface Option {
  name: string;
  description: string | null;
  group: string;
  /** `false`: no module declares it; only the code of the app knows what it is. */
  declared: boolean;
  /** `false`: the configuration of the project does not use it now, so it changes nothing in a plan. */
  available: boolean;
}
export interface FeatureOption extends Option {
  code: string;
}
export interface LimitOption extends Option {
  metric: string;
  period: LimitPeriod;
  /** What an empty field means: no limit, nothing is allowed, or the value of the configuration. */
  whenEmpty: "unlimited" | "none" | "default";
  defaultValue: number | null;
  max: number | null;
}
export interface CreditOption extends Option {
  type: string;
}
export interface PlanOptions {
  groups: readonly { key: string; name: string }[];
  features: readonly FeatureOption[];
  limits: readonly LimitOption[];
  credits: readonly CreditOption[];
}

export const NO_OPTIONS: PlanOptions = { groups: [], features: [], limits: [], credits: [] };

/** The group of what the app adds (`APP_GROUP` of the backend). */
export const APP_GROUP = "app";

export interface FeatureGroup {
  key: string;
  /** `null`: the backend gave no name (a feature just typed, in a catalog without that group). */
  name: string | null;
  items: FeatureOption[];
}

/**
 * The features the editor offers, by group: the ones that can be used now, plus the ones the plan already has. The ones of
 * the AI have a section of their own.
 */
export function featureGroups(options: PlanOptions, chosen: readonly string[]): FeatureGroup[] {
  const known = options.features.filter(
    (item) => !isAiFeature(item.code) && (item.available || chosen.includes(item.code)),
  );
  const typed = chosen
    .filter((code) => !isAiFeature(code) && !options.features.some((item) => item.code === code))
    .map((code): FeatureOption => ({
      code,
      name: humanize(code),
      description: null,
      group: APP_GROUP,
      declared: false,
      available: true,
    }));
  const groups: FeatureGroup[] = [];
  for (const item of [...known, ...typed]) {
    const group = groups.find((entry) => entry.key === item.group);
    if (group !== undefined) group.items.push(item);
    else
      groups.push({
        key: item.group,
        name: options.groups.find((entry) => entry.key === item.group)?.name ?? null,
        items: [item],
      });
  }
  return groups;
}

/** The limits with a field of their own: `main`, what a customer asks about; `more`, the ones that already have a sensible value. */
export function limitFields(
  options: PlanOptions,
  used: readonly string[],
): { main: LimitOption[]; more: LimitOption[] } {
  const shown = options.limits.filter(
    (item) =>
      item.declared && !isAiLimit(item.metric) && (item.available || used.includes(item.metric)),
  );
  return {
    main: shown.filter((item) => item.whenEmpty !== "default"),
    more: shown.filter((item) => item.whenEmpty === "default"),
  };
}

/** Whether [metric] is a limit the catalog has by name (any other one is of the app: its row says its name and its period). */
export const isNamedLimit = (options: PlanOptions, metric: string): boolean =>
  options.limits.some((item) => item.declared && item.metric === metric);

/** The kinds of credits a plan can give besides the ones of the AI, with the ones it already gives. */
export function creditFields(options: PlanOptions, used: readonly string[]): CreditOption[] {
  const known = options.credits.filter((item) => !isAiCredit(item.type));
  const typed = used
    .filter((type) => !isAiCredit(type) && !options.credits.some((item) => item.type === type))
    .map((type): CreditOption => ({
      type,
      name: humanize(type),
      description: null,
      group: APP_GROUP,
      declared: false,
      available: true,
    }));
  return [...known, ...typed].filter((item) => item.available || used.includes(item.type));
}

/** code -> name of everything the catalog knows, for the preview of the card. */
export const namesOf = (options: PlanOptions): PlanNames => ({
  features: Object.fromEntries(options.features.map((item) => [item.code, item.name])),
  limits: Object.fromEntries(options.limits.map((item) => [item.metric, item.name])),
  credits: Object.fromEntries(options.credits.map((item) => [item.type, item.name])),
});

/** The name of a limit of the app without its period: `matches_per_month` is "Matches". */
export const limitName = (metric: string, period: LimitPeriod): string =>
  humanize(metricBase(metric, period));

/**
 * The code of a new plan while nobody typed one: it follows the name. A name with nothing the backend accepts (Japanese) gets
 * a short one of its own; one typed by hand is never touched.
 */
export function followName(
  code: string,
  before: string,
  after: string,
  random: () => number = Math.random,
): string {
  const own = /^plan-[a-z0-9]{4}$/.test(code);
  if (code !== "" && !own && code !== codeOf(before)) return code;
  const made = codeOf(after);
  if (made !== "" || after.trim() === "") return made;
  return own ? code : `plan-${random().toString(36).slice(2).padEnd(4, "0").slice(0, 4)}`;
}

/** A code out of a name, the way the backend wants it: "Plan Básico" is `plan-basico`; "" when nothing is left (Japanese). */
export const codeOf = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
