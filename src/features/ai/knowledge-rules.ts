/**
 * 4c, what the AI may use (d25): the files of the company (and the attachments), the general knowledge of the model, the
 * web and (5b, d29) the app itself, with the permissions of the person. The platform decides which kinds exist, the company decides each one (off, on, or each person chooses with a
 * default), and the person chooses the kinds left open. Pure: the DAL fills the view, the chat keeps the choice of the
 * person on the device, and these rules say what a question uses and how the screen names it.
 */

export const KNOWLEDGE_KINDS = ["sources", "general", "web", "app"] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

export const KNOWLEDGE_MODES = ["off", "on", "choice"] as const;
export type KnowledgeMode = (typeof KNOWLEDGE_MODES)[number];

/** 5b: what the AI may do in the app: only read, or also change what the person approves one by one. */
export const APP_LEVELS = ["read", "approve"] as const;
export type AppLevel = (typeof APP_LEVELS)[number];

/**
 * Why a kind does not exist for this company: no module rag, no web search on the platform, or not in the plan; for the
 * app, the piece is off, or its model did not pass the exam of the agents (or is taking it now).
 */
export const UNAVAILABLE_REASONS = [
  "no_rag",
  "no_provider",
  "not_in_plan",
  "app_off",
  "model_not_fit",
  "model_examining",
] as const;
export type KnowledgeUnavailable = (typeof UNAVAILABLE_REASONS)[number];

/** The model of the app may pass its exam later: the company chooses now, and it counts when the model is fit. */
const LATER: readonly (KnowledgeUnavailable | null)[] = ["model_not_fit", "model_examining"];

/** One kind as the backend shows it to this person. */
export interface KnowledgeRule {
  mode: KnowledgeMode;
  /** For `choice`: on to start. */
  default: boolean;
  available: boolean;
  unavailableReason: KnowledgeUnavailable | null;
  /** Set by the company (or the platform): the person cannot change it. */
  locked: boolean;
  /** What a question uses when the person sends nothing. */
  value: boolean;
}

/** `GET /ai/knowledge`: what the AI may use in the company entered (or on the platform, without companies). */
export interface KnowledgeView {
  rules: Record<KnowledgeKind, KnowledgeRule>;
  /** 5b: what the AI may do in the app. */
  appLevel: AppLevel;
  /** 5b: the levels of AI whose model may use the app (it passed the exam of the agents). */
  appTiers: Readonly<Record<string, boolean>>;
  /** company: the company decides; platform: the defaults of the platform (single mode). */
  scope: "company" | "platform";
  /** The company chose (else it follows the defaults of the platform). */
  custom: boolean;
  canEdit: boolean;
  /** The credits of one search of the web (0 without the module credits). */
  webCredits: number;
  /** 3.2.5: how many files the AI may read here (`null`: not known); 0 and the files on: the chat says there are none. */
  files: number | null;
  /** Where a search of the web looks: the whole web, or only Wikipedia (free, no news nor prices; backend 3.1.26). */
  webSource: WebSource;
  updatedAt: string | null;
}

/** Where a search of the web looks. */
export type WebSource = "web" | "wikipedia";

/** What a question uses: each kind on or off. */
export type KnowledgeChoice = Record<KnowledgeKind, boolean>;

/** The policy a company saves: each kind with its mode and, for `choice`, its default; the app, also what it may do. */
export type KnowledgePolicy = Record<KnowledgeKind, { mode: KnowledgeMode; default: boolean }> & {
  app: { mode: KnowledgeMode; default: boolean; level: AppLevel };
};

/** Where this device keeps the choice of the person (only the kinds the person may choose count). */
export const KNOWLEDGE_CHOICE_KEY = "tenshi.ai.chat.knowledge";

/** The reasons of a refusal of the chat about what it may use. */
export const KNOWLEDGE_LOCKED = "knowledge_locked";
export const NOTHING_TO_USE = "nothing_to_use";
export const WEB_FAILED = "web_failed";

/** A kind the person chooses: open to choose and available. */
export const isOpen = (rule: KnowledgeRule) => rule.available && !rule.locked;

/** A kind the chat shows: available (one the platform or the plan does not have is not offered). */
export const isShown = (rule: KnowledgeRule) => rule.available;

/** The company may decide a kind now: it is available, or it only waits for its model to pass the exam. */
export const isDecidable = (rule: KnowledgeRule) =>
  rule.available || LATER.includes(rule.unavailableReason);

/** 5b: the view for one level of AI: the app is left out when the model of that level may not use it. */
export function viewForTier(view: KnowledgeView, tier: string): KnowledgeView {
  if (!view.rules.app.available || view.appTiers[tier] !== false) return view;
  const app = { ...view.rules.app, available: false, value: false, locked: true };
  return { ...view, rules: { ...view.rules, app } };
}

/** Reads what the device kept: only true or false of the known kinds (anything else is left out). */
export function readStoredChoice(raw: string | null): Partial<KnowledgeChoice> {
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const stored: Partial<KnowledgeChoice> = {};
    for (const kind of KNOWLEDGE_KINDS) {
      const value = (parsed as Record<string, unknown>)[kind];
      if (typeof value === "boolean") stored[kind] = value;
    }
    return stored;
  } catch {
    return {};
  }
}

/**
 * What a question uses: the value of a locked kind, else what the person chose, else the default. When that leaves
 * nothing on, the first open kind of the files and the general knowledge is turned on (never the web: it costs; nor the
 * app).
 */
export function effectiveChoice(
  view: KnowledgeView,
  stored: Partial<KnowledgeChoice>,
): KnowledgeChoice {
  const choice = {} as KnowledgeChoice;
  for (const kind of KNOWLEDGE_KINDS) {
    const rule = view.rules[kind];
    choice[kind] = isOpen(rule) ? (stored[kind] ?? rule.value) : rule.available && rule.value;
  }
  if (!KNOWLEDGE_KINDS.some((kind) => choice[kind])) {
    const first = (["sources", "general"] as const).find((kind) => isOpen(view.rules[kind]));
    if (first !== undefined) choice[first] = true;
  }
  return choice;
}

/** The last kind on cannot be turned off: the AI needs something to answer with. */
export const canTurnOff = (choice: KnowledgeChoice, kind: KnowledgeKind) =>
  !choice[kind] || KNOWLEDGE_KINDS.some((other) => other !== kind && choice[other]);

/** What the question sends: only the kinds the person may choose (a value against a lock is refused). */
export function askOf(
  view: KnowledgeView | null,
  choice: KnowledgeChoice | null,
): Partial<KnowledgeChoice> {
  if (view === null || choice === null) return {};
  const ask: Partial<KnowledgeChoice> = {};
  for (const kind of KNOWLEDGE_KINDS) if (isOpen(view.rules[kind])) ask[kind] = choice[kind];
  return ask;
}

/** What is added to the name of the mix, in this order. */
export type MixExtra = "web" | "app";

/** The name of the mix ("files first", "only the files", "general knowledge"...) and what is added ("+ web + the app"). */
export function mixOf(choice: KnowledgeChoice): {
  name: "filesFirst" | "onlyFiles" | "general" | "onlyWeb" | "onlyApp";
  extras: readonly MixExtra[];
} {
  const extras = (["web", "app"] as const).filter((kind) => choice[kind]);
  if (choice.sources) return { name: choice.general ? "filesFirst" : "onlyFiles", extras };
  if (choice.general) return { name: "general", extras };
  return choice.web
    ? { name: "onlyWeb", extras: extras.filter((kind) => kind !== "web") }
    : { name: "onlyApp", extras: [] };
}

/** The policy a company would save from the view (what the card starts with): a kind not decidable can only be off. */
export function policyOf(view: KnowledgeView): KnowledgePolicy {
  const ruleOf = (kind: KnowledgeKind): { mode: KnowledgeMode; default: boolean } => {
    const rule = view.rules[kind];
    return isDecidable(rule)
      ? { mode: rule.mode, default: rule.default }
      : { mode: "off", default: false };
  };
  return {
    sources: ruleOf("sources"),
    general: ruleOf("general"),
    web: ruleOf("web"),
    app: { ...ruleOf("app"), level: view.appLevel },
  };
}

/** A policy leaves something to answer with: a kind available that is on, or that each person may choose. */
export const policyUsable = (view: KnowledgeView, policy: KnowledgePolicy) =>
  KNOWLEDGE_KINDS.some((kind) => view.rules[kind].available && policy[kind].mode !== "off");
