"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Banner, Button, toast } from "@/components/ui";
import { setNewsEmailsAction } from "../actions/profile";

/**
 * "Do you want news by email?", once, for who was never asked: an account of a social sign-in, or one from before the
 * application had news. Yes and no are both an answer, so it never comes back (the layout draws it only while the
 * backend says `answered: false`); it can be changed later in Preferences.
 */
export function NewsQuestion() {
  const t = useTranslations("account.news");
  const [pending, startTransition] = useTransition();
  const answer = (wanted: boolean) => {
    startTransition(async () => {
      const result = await setNewsEmailsAction(wanted);
      toast(
        result.ok === true
          ? { title: t(wanted ? "on" : "off"), tone: "success" }
          : { title: t("failed"), tone: "danger" },
      );
    });
  };
  return (
    <div data-testid="news-question">
      <Banner tone="info">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span>{t("question.text")}</span>
          <span className="ms-auto flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                answer(true);
              }}
            >
              {t("question.yes")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                answer(false);
              }}
            >
              {t("question.no")}
            </Button>
          </span>
        </span>
      </Banner>
    </div>
  );
}
