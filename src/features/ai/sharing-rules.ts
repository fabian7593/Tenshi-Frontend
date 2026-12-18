/**
 * Sharing a conversation inside the company (phase 3, step 7; backend 3.1.11): who reads it, the people chosen and the
 * link. Pure; the DAL fills these views and the backend decides again on every call.
 */

import type { ToolUse } from "./chat-rules";

/** Who reads a conversation besides its owner. */
export const SHARE_AUDIENCES = ["none", "organization", "people"] as const;
export type ShareAudience = (typeof SHARE_AUDIENCES)[number];

/** The most people one conversation is shared with (the backend checks it again). */
export const SHARE_MAX_PEOPLE = 100;

/** How many people the backend finds at once: the person writes a name to reach the others. */
export const PEOPLE_FOUND_MAX = 20;

/** How many conversations shared with me the list shows before "See more", and how many it reads each time. */
export const SHARED_FIRST = 3;
export const SHARED_PAGE = 20;

export interface SharePerson {
  id: string;
  name: string;
}

/** Who reads one of my conversations now. */
export interface ShareState {
  audience: ShareAudience;
  people: readonly SharePerson[];
}

/** A conversation of another person that I may read. */
export interface SharedRow {
  id: string;
  title: string;
  /** The name of its owner; `null` when the backend does not know it. */
  owner: string | null;
}

export interface SharedPage {
  rows: readonly SharedRow[];
  total: number;
}

/** What the chat knows of sharing here. No sharing at all (it is off, or there is no company) is `null`. */
export interface ChatSharing {
  /** `not_in_plan`: the button explains it. */
  piece: "on" | "not_in_plan";
  company: { id: string; name: string };
  /** The person may share their conversations (`ai.update`). */
  canShare: boolean;
  /** The page of the plans, for who manages the billing. */
  plansHref: string | null;
  /** The app has credits: each person pays for their own questions. */
  paid: boolean;
  withMe: SharedPage;
}

/** "Chosen people" without anybody yet is nobody: the backend keeps it as only me until the first one is chosen. */
export const effective = (state: ShareState): ShareState =>
  state.audience === "people" && state.people.length > 0
    ? state
    : { audience: state.audience === "people" ? "none" : state.audience, people: [] };

/** Whether two states give the conversation to the same people. */
export const sameReaders = (one: ShareState, other: ShareState): boolean => {
  const [a, b] = [effective(one), effective(other)];
  const ids = (state: ShareState) => state.people.map((person) => person.id).sort();
  return a.audience === b.audience && ids(a).join() === ids(b).join();
};

/** [people] with [person] in or out. */
export const withPerson = (
  people: readonly SharePerson[],
  person: SharePerson,
  chosen: boolean,
): SharePerson[] => [
  ...people.filter((item) => item.id !== person.id),
  ...(chosen ? [person] : []),
];

/**
 * The people of the list. Without a search, the ones chosen before ([first]) go first; with one, who was found does, and
 * the chosen ones stay after them: a search never hides who reads the conversation.
 */
export function listedPeople(
  first: readonly SharePerson[],
  found: readonly SharePerson[],
  searching: boolean,
): SharePerson[] {
  const [top, rest] = searching ? [found, first] : [first, found];
  return [...top, ...rest.filter((person) => !top.some((item) => item.id === person.id))];
}

/**
 * The page the link opens. It says the company too: a person who works in another of theirs is told to change to it,
 * instead of finding nothing (as the links of the emails).
 */
export const sharePath = (companyId: string, conversationId: string): string =>
  `/open?company=${encodeURIComponent(companyId)}&to=${encodeURIComponent(`/ai/chat/${conversationId}`)}`;

/** [page] with the next one after it, without repeating one that moved between both readings. */
export const withNextPage = (page: SharedPage, next: SharedPage): SharedPage => ({
  rows: [...page.rows, ...next.rows.filter((row) => !page.rows.some((item) => item.id === row.id))],
  total: next.total,
});

/** The tool that draws a chart or a table under an answer. */
const REPORT_TOOL = "report_query";

/** An answer that drew a chart and comes without it: the backend gives the charts only to who asked. */
export const drewChart = (message: { tools: readonly ToolUse[]; cards: readonly unknown[] }) =>
  message.cards.length === 0 &&
  message.tools.some((tool) => tool.name === REPORT_TOOL && tool.status === "ok");
