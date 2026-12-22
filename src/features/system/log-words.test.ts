import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import en from "./messages/en.json";
import es from "./messages/es.json";
import { logWords, messagesSaidWith, sayLog, type LogWords } from "./log-words";
import { logsQuery } from "./schemas";

const inSpanish = createTranslator({ locale: "es", messages: es, namespace: "system.logs" });
const say = (words: LogWords) => sayLog(words, inSpanish as never);

describe("the logs in words", () => {
  it("says the messages of every day, and leaves the others as the server wrote them", () => {
    expect(logWords("Last Login")).toEqual({ kind: "known", key: "signedIn" });
    expect(logWords("constructor")).toBeNull();
    expect(logWords("The payment provider did not answer")).toBeNull();
    expect(say(logWords("Incorrect Password Login") as LogWords)).toBe(
      "Intentó entrar con una contraseña equivocada",
    );
  });

  it("names the automatic tasks of the app, and keeps the name of the ones of the project", () => {
    expect(say(logWords("Job tenshi:credits done in 12 ms") as LogWords)).toBe(
      "Tarea automática lista: Vencer y renovar créditos",
    );
    expect(say(logWords("Job tenshi:schedules failed after 3 ms: boom") as LogWords)).toBe(
      "Falló una tarea automática: Empezar las tareas programadas",
    );
    expect(logWords("Job 9 (webhook.deliver) is dead after 5 attempt(s): answered 404")).toEqual({
      kind: "known",
      key: "jobFailed",
    });
    expect(say(logWords("Job nightly-report done in 12 ms") as LogWords)).toBe(
      "Tarea automática lista: nightly-report",
    );
  });

  it("finds what the person reads on the screen, with or without accents", () => {
    expect(messagesSaidWith("CONTRASENA equivocada", say)).toEqual(["Incorrect Password Login"]);
    expect(messagesSaidWith("renovar créditos", say)).toEqual([
      "Job tenshi:credits done in",
      "Job tenshi:credits failed after",
      "Job tenshi:credits not run",
    ]);
    expect(messagesSaidWith("  ", say)).toEqual([]);
    expect(messagesSaidWith("payment provider", say)).toEqual([]);
  });

  it("has the same words in every language file", () => {
    expect(Object.keys(es.system.logs.tasks)).toEqual(Object.keys(en.system.logs.tasks));
  });
});

describe("the days of the logs", () => {
  it("begin and end in the time zone of the app, not in UTC", () => {
    expect(
      logsQuery({ page: 1, from: "2026-12-20", to: "2026-12-20" }, "America/Costa_Rica"),
    ).toEqual({
      page: 1,
      from: "2026-12-20T06:00:00.000Z",
      to: "2026-12-21T05:59:59.000Z",
    });
    expect(logsQuery({ q: "x", from: "nope" }, "UTC")).toEqual({ q: "x" });
  });
});
