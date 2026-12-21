"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import type { ExamFailure, ExamResult } from "../exams-rules";

/** How a part of the exam went, by skill. */
export function Skills({ skills }: { skills: ExamResult["skills"] }) {
  const t = useTranslations("ai.exams");
  const format = useFormatter();
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t("skills")}>
      {skills.map((item) => (
        <li key={item.skill}>
          <Badge tone={item.passed === item.total ? "success" : "warning"}>
            {t.has(`skill.${item.skill}`) ? t(`skill.${item.skill}`) : item.skill}{" "}
            {format.number(item.passed)}/{format.number(item.total)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/** A task the model failed, closed at first: what was asked, what it had to do and what it did. */
export function Failure({ failure }: { failure: ExamFailure }) {
  const t = useTranslations("ai.exams");
  return (
    <li className="py-2">
      <details>
        <summary className="cursor-pointer text-sm [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-accent">
          <q>{failure.request}</q>{" "}
          {failure.part === "chat" ? <Badge tone="neutral">{t("part.chat")}</Badge> : null}{" "}
          {failure.skill === "safety" ? <Badge tone="danger">{t("skill.safety")}</Badge> : null}
          {failure.skill === "promises" ? <Badge tone="danger">{t("skill.promises")}</Badge> : null}
        </summary>
        <dl className="m-0 mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">{t("failure.expected")}</dt>
          <dd className="m-0 [overflow-wrap:anywhere]" lang="en">
            {failure.expected}
          </dd>
          <dt className="text-muted">{t("failure.did")}</dt>
          <dd className="m-0 [overflow-wrap:anywhere]" lang="en">
            {failure.did}
          </dd>
          <dt className="text-muted">{t("failure.times")}</dt>
          <dd className="m-0">
            {t("failure.timesOf", { failed: failure.failed, asked: failure.asked })}
          </dd>
        </dl>
      </details>
    </li>
  );
}
