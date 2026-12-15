/**
 * 4c, what the AI may use (d25): the files of the company (and the attachments), the general knowledge of the model and
 * the web. The platform decides which kinds exist, the company decides each one (off, on, or each person chooses with a
 * default), and the person chooses the kinds left open. Pure: the DAL fills the view, the chat keeps the choice of the
 * person on the device, and these rules say what a question uses and how the screen names it.
 */

export const KNOWLEDGE_KINDS = ["sources", "general", "web"] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

export const KNOWLEDGE_MODES = ["off", "on", "choice"] as const;
export type KnowledgeMode = (typeof KNOWLEDGE_MODES)[number];

/** Why a kind does not exist for this company: no module rag, no web search on the platform, or not in the plan. */
export type KnowledgeUnavailable = "no_rag" | "no_provider" | "not_in_plan";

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
  /** company: the company decides; platform: the defaults of the platform (single mode). */
  scope: "company" | "platform";
  /** The company chose (else it follows the defaults of the platform). */
  custom: boolean;
  canEdit: boolean;
  /** The credits of one search of the web (0 without the module credits). */
  webCredits: number;
  updatedAt: string | null;
}

/** What a question uses: each kind on or off. */
export type KnowledgeChoice = Record<KnowledgeKind, boolean>;

/** The policy a company saves: each kind with its mode and, for `choice`, its default. */
export type KnowledgePolicy = Record<KnowledgeKind, { mode: KnowledgeMode; default: boolean }>;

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
 * nothing on, the first open kind of the files and the general knowledge is turned on (never the web: it costs).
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

/** The name of the mix: "files first", "only the files", "general knowledge" or "only the web", and whether "+ web". */
export function mixOf(choice: KnowledgeChoice): {
  name: "filesFirst" | "onlyFiles" | "general" | "onlyWeb";
  web: boolean;
} {
  if (choice.sources) return { name: choice.general ? "filesFirst" : "onlyFiles", web: choice.web };
  if (choice.general) return { name: "general", web: choice.web };
  return { name: "onlyWeb", web: false };
}

/** The policy a company would save from the view (what the card starts with): a kind not available can only be off. */
export function policyOf(view: KnowledgeView): KnowledgePolicy {
  const policy = {} as KnowledgePolicy;
  for (const kind of KNOWLEDGE_KINDS) {
    const rule = view.rules[kind];
    policy[kind] = rule.available
      ? { mode: rule.mode, default: rule.default }
      : { mode: "off", default: false };
  }
  return policy;
}

/** A policy leaves something to answer with: a kind available that is on, or that each person may choose. */
export const policyUsable = (view: KnowledgeView, policy: KnowledgePolicy) =>
  KNOWLEDGE_KINDS.some((kind) => view.rules[kind].available && policy[kind].mode !== "off");
