"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { InfoTip, Switch, toast } from "@/components/ui";
import { setNoticeChoiceAction } from "../actions/notices";
import { NOTICE_CHANNELS, type NoticeChannel, type NoticeTopic } from "../schemas";
import { SectionCard } from "./section-card";

/**
 * Which notices the person receives, by topic and by channel. What nobody can turn off (the emails of security, and the
 * bell of what is about money or access) shows a lock instead of a switch.
 */
export function NoticeChoices({ topics }: { topics: NoticeTopic[] }) {
  const t = useTranslations("account.notices");
  const [shown, setShown] = useState(topics);
  const [, startTransition] = useTransition();

  const put = (topic: string, channel: NoticeChannel, on: boolean) => {
    setShown((all) =>
      all.map((item) =>
        item.key === topic && item[channel] !== null
          ? { ...item, [channel]: { ...item[channel], on } }
          : item,
      ),
    );
  };
  const choose = (topic: NoticeTopic, channel: NoticeChannel, on: boolean) => {
    put(topic.key, channel, on);
    startTransition(async () => {
      const result = await setNoticeChoiceAction({ topic: topic.key, channel, on });
      if (result.ok === true) return;
      put(topic.key, channel, !on);
      toast({ title: t("failed"), tone: "danger" });
    });
  };

  return (
    <div id="notices" className="scroll-mt-24">
      <SectionCard title={t("title")} description={t("description")}>
        <div
          aria-hidden="true"
          className="hidden grid-cols-[1fr_6rem_6rem] gap-4 text-center text-xs font-medium text-muted sm:grid"
        >
          <span />
          {NOTICE_CHANNELS.map((channel) => (
            <span key={channel}>{t(`channel.${channel}`)}</span>
          ))}
        </div>
        <ul className="flex flex-col divide-y divide-border">
          {shown.map((topic) => (
            <li
              key={topic.key}
              data-topic={topic.key}
              className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[1fr_6rem_6rem] sm:items-center sm:gap-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">{topic.name}</p>
                <p className="text-sm text-muted">{topic.description}</p>
              </div>
              {NOTICE_CHANNELS.map((channel) => (
                <ChannelCell
                  key={channel}
                  topic={topic}
                  channel={channel}
                  onChange={(on) => {
                    choose(topic, channel, on);
                  }}
                />
              ))}
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}

/** The topics whose locked channel has its own reason; any other locked one gives the general reason. */
const WHY_KEYS = new Set([
  "security",
  "payments",
  "plan",
  "credits",
  "companies",
  "platform_payments",
  "platform_ai",
]);

/** One channel of a topic: its switch, "Always" with a lock, or nothing when its notices never use it. */
function ChannelCell({
  topic,
  channel,
  onChange,
}: {
  topic: NoticeTopic;
  channel: NoticeChannel;
  onChange: (on: boolean) => void;
}) {
  const t = useTranslations("account.notices");
  const choice = topic[channel];
  const name = t(`channel.${channel}`);
  if (choice === null) return <span aria-hidden="true" className="hidden sm:block" />;
  return (
    <div className="flex items-center justify-between gap-3 sm:justify-center">
      <span aria-hidden="true" className="text-sm text-muted sm:hidden">
        {name}
      </span>
      {choice.fixed ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted">
          <Lock aria-hidden="true" className="size-3.5" />
          <span className="sr-only">{`${topic.name}, ${name}: `}</span>
          {t("always")}
          <InfoTip
            label={t("why.label", { topic: topic.name, channel: name })}
            help={t(`why.${WHY_KEYS.has(topic.key) ? topic.key : "other"}`)}
          />
        </span>
      ) : (
        <Switch
          label={t("switch", { topic: topic.name, channel: name })}
          checked={choice.on}
          onCheckedChange={onChange}
        />
      )}
    </div>
  );
}
