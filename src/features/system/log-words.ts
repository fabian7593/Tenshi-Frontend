/**
 * The logs in words. The server writes its messages in English, for whoever maintains the app; the ones that happen
 * every day (somebody signed in, a wrong password, an automatic task) are said in the language of the person. Anything
 * else is shown as it was written.
 */

import type { useTranslations } from "next-intl";

/** The message of the server, and the key of its words (`system.logs.known.*`). */
const KNOWN = {
  "Last Login": "signedIn",
  Logout: "signedOut",
  "Logout of every session": "signedOutAll",
  "Incorrect Password Login": "wrongPassword",
  "Login failed: unknown account": "unknownAccount",
  "Login failed: password too long": "passwordTooLong",
  "Login refused: account locked": "locked",
  "Login refused: account not confirmed": "notConfirmed",
  "Login refused: account suspended": "suspended",
  "Register User": "registered",
  "Register attempt with an existing email": "registeredAgain",
  "Recover User": "recovered",
  "Resend confirmation": "confirmationSent",
  "Forgot passsword": "forgot",
  "Forgot password": "forgot",
  "Reset password": "reset",
  "Password changed": "passwordChanged",
  "Incorrect current password": "wrongCurrent",
  "Email change requested": "emailRequested",
  "Email changed": "emailChanged",
  "Email change canceled": "emailCanceled",
} as const;

/** The automatic tasks of the app (`system.logs.tasks.*`); one of the project keeps its own name. */
export const TASKS = [
  "ai-exams",
  "ai-runs",
  "credits",
  "custom-domains",
  "embeddings",
  "organization-closings",
  "payments-reconcile",
  "purge-audit-logs",
  "purge-auth-tickets",
  "purge-customer-chat",
  "purge-jobs",
  "purge-revoked-tokens",
  "purge-schedule-runs",
  "purge-user-sessions",
  "purge-webhook-deliveries",
  "schedules",
  "subscriptions",
  "uploads-cleanup",
] as const;
export type Task = (typeof TASKS)[number];

export type LogWords =
  | { kind: "known"; key: (typeof KNOWN)[keyof typeof KNOWN] | "jobFailed" }
  | {
      kind: "task";
      key: "taskDone" | "taskFailed" | "taskNotRun";
      /** A task of the app, or the name of one of the project. */
      task: Task | { name: string };
    };

/** A job of the queue that used all its attempts ("Job 9 (email.send) is dead after 5 attempt(s): ..."). */
const DEAD = /^Job \d+ \(.{1,120}?\) is dead after /;
const JOB = /^Job (\S+) (done in|failed after|not run)/;
const taskOf = (name: string): Task | { name: string } => {
  const own = name.replace(/^tenshi:/, "");
  return TASKS.find((task) => name.startsWith("tenshi:") && task === own) ?? { name };
};

/** The words of a message, with the translator of `system.logs`. */
export function sayLog(
  words: LogWords,
  t: ReturnType<typeof useTranslations<"system.logs">>,
): string {
  if (words.kind === "known") return t(`known.${words.key}`);
  const task = typeof words.task === "string" ? t(`tasks.${words.task}`) : words.task.name;
  return t(`known.${words.key}`, { task });
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * A person searches the words on the screen, and the server only knows its own: the beginnings of the messages whose
 * words hold [text], for `GET /logs?starts=`.
 */
export function messagesSaidWith(text: string, say: (words: LogWords) => string): string[] {
  const wanted = plain(text.trim());
  if (wanted === "") return [];
  const has = (words: LogWords) => plain(say(words)).includes(wanted);
  const ends = { taskDone: "done in", taskFailed: "failed after", taskNotRun: "not run" } as const;
  return [
    ...Object.entries(KNOWN)
      .filter(([, key]) => has({ kind: "known", key }))
      .map(([message]) => message),
    ...TASKS.flatMap((task) =>
      (Object.keys(ends) as (keyof typeof ends)[])
        .filter((key) => has({ kind: "task", key, task }))
        .map((key) => `Job tenshi:${task} ${ends[key]}`),
    ),
  ];
}

/** The words of a message of the server, or `null` when it is one nobody described. */
export function logWords(message: string): LogWords | null {
  const text = message.trim();
  if (Object.hasOwn(KNOWN, text)) return { kind: "known", key: KNOWN[text as keyof typeof KNOWN] };
  if (DEAD.test(text)) return { kind: "known", key: "jobFailed" };
  const job = JOB.exec(text);
  if (job === null) return null;
  const [, name = "", end] = job;
  return {
    kind: "task",
    key: end === "done in" ? "taskDone" : end === "not run" ? "taskNotRun" : "taskFailed",
    task: taskOf(name),
  };
}
