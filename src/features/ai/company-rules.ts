/**
 * 4d, the rules of a company (d26, backend 3.1.21): what its AI talks about and what it never does. The backend checks them
 * before the model (the words and competitors in code, the topic with a short check) and after it (the words and the
 * competitors again); a question out of bounds gets the message for out of bounds. Pure: the DAL fills the view, the editor
 * keeps a draft, and these rules compare, clean and count it.
 */

/** A topic the AI never talks about: one line, and an example question that helps the check. */
export interface ForbiddenTopic {
  name: string;
  example: string;
}

export const HARMFUL_LEVELS = ["standard", "strict"] as const;
export type HarmfulLevel = (typeof HARMFUL_LEVELS)[number];

/** The rules of a company, as they are saved. */
export interface CompanyRules {
  business: string;
  /** The AI helps only with the business, the everyday work of the team and the app (backend 3.1.25). */
  onlyWork: boolean;
  competitors: string[];
  speakWell: boolean;
  forbiddenTopics: ForbiddenTopic[];
  blockedWords: string[];
  noPromises: boolean;
  harmful: HarmfulLevel;
  /** The text a person reads out of bounds; empty: the one of Tenshi (`defaultMessage`). */
  message: string;
}

/** The longest texts and lists the backend accepts (they go with every question). */
export interface RulesLimits {
  businessChars: number;
  messageChars: number;
  competitors: number;
  competitorChars: number;
  topics: number;
  topicNameChars: number;
  topicExampleChars: number;
  words: number;
  wordChars: number;
}

/** `GET /ai/rules`. */
export interface RulesView {
  /** company: the company writes them; platform: the defaults of the platform (single mode, read only). */
  scope: "company" | "platform";
  /** The company wrote its own (else it follows the defaults of the platform). */
  custom: boolean;
  canEdit: boolean;
  canSeeStopped: boolean;
  rules: CompanyRules;
  /** The rules an agency shares with this client workspace (read only), else null. */
  agency: CompanyRules | null;
  /** The topics and words the platform forbids in every company (null without companies). */
  platform: { forbiddenTopics: ForbiddenTopic[]; blockedWords: string[] } | null;
  /** Only an agency: whether its client workspaces follow these rules too (null elsewhere). */
  sharedWithClients: boolean | null;
  /** The message of Tenshi for out of bounds, in the language of the person. */
  defaultMessage: string;
  checkEnabled: boolean;
  /** About how many tokens the block of rules adds to each question. */
  tokens: number;
  limits: RulesLimits;
  updatedBy: string | null;
  updatedAt: string | null;
}

/** What the editor saves. */
export interface RulesDraft {
  rules: CompanyRules;
  sharedWithClients: boolean | null;
}

/** The rules a question or an answer may break, as the list of the questions stopped names them. */
export const STOP_RULES = [
  "blocked_word",
  "competitor",
  "off_topic",
  "forbidden_topic",
  "harmful",
] as const;
export type StopRule = (typeof STOP_RULES)[number];

/** One question or answer the rules stopped (never its text). */
export interface StoppedItem {
  id: string;
  rule: StopRule;
  /** What of the rules it matched: the word, the name of the competitor, the topic. */
  detail: string | null;
  /** question: before the model (not charged); answer: after it. */
  stage: "question" | "answer";
  date: string;
  person: string | null;
}

/** `GET /ai/rules/stopped`. */
export interface StoppedPage {
  days: number;
  total: number;
  byRule: Record<StopRule, number>;
  items: StoppedItem[];
}

/** The periods the list of the questions stopped offers, in days. */
export const STOPPED_DAYS = [7, 30, 90] as const;

/** How many questions stopped a page reads. */
export const STOPPED_PAGE = 20;

/** One line: the spaces and the new lines become one space. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** A list without empty items nor repeats (case aside), each one on one line. */
export function cleanList(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const item of items) {
    const text = oneLine(item);
    if (text === "" || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    list.push(text);
  }
  return list;
}

/** The rules as the backend keeps them: one line each, without empty topics nor repeats. */
export function cleanRules(rules: CompanyRules): CompanyRules {
  const names = new Set<string>();
  const topics: ForbiddenTopic[] = [];
  for (const topic of rules.forbiddenTopics) {
    const name = oneLine(topic.name);
    if (name === "" || names.has(name.toLowerCase())) continue;
    names.add(name.toLowerCase());
    topics.push({ name, example: oneLine(topic.example) });
  }
  return {
    ...rules,
    business: oneLine(rules.business),
    competitors: cleanList(rules.competitors),
    forbiddenTopics: topics,
    blockedWords: cleanList(rules.blockedWords),
    message: oneLine(rules.message),
  };
}

/** Whether two sets of rules are the same once clean. */
export const sameRules = (a: CompanyRules, b: CompanyRules) =>
  JSON.stringify(cleanRules(a)) === JSON.stringify(cleanRules(b));

/** What is too long or too many in [rules] (empty: it can be saved). */
export function rulesProblems(rules: CompanyRules, limits: RulesLimits): string[] {
  const clean = cleanRules(rules);
  const problems: string[] = [];
  if (clean.business.length > limits.businessChars) problems.push("business");
  if (clean.message.length > limits.messageChars) problems.push("message");
  if (
    clean.competitors.length > limits.competitors ||
    clean.competitors.some((item) => item.length > limits.competitorChars)
  )
    problems.push("competitors");
  if (
    clean.blockedWords.length > limits.words ||
    clean.blockedWords.some((item) => item.length > limits.wordChars)
  )
    problems.push("blockedWords");
  if (
    clean.forbiddenTopics.length > limits.topics ||
    clean.forbiddenTopics.some(
      (topic) =>
        topic.name.length > limits.topicNameChars ||
        topic.example.length > limits.topicExampleChars,
    ) ||
    rules.forbiddenTopics.some(
      (topic) => oneLine(topic.name) === "" && oneLine(topic.example) !== "",
    )
  )
    problems.push("forbiddenTopics");
  return problems;
}
