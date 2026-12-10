"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button, toast } from "@/components/ui";
import { sendTestNotificationAction } from "../send-test";

/**
 * "Send me a test": sends this version of the notification (its language) to the person who is signed in and says by which
 * channels it went.
 */
export function SendTestButton({ id, disabled = false }: { id: string; disabled?: boolean }) {
  const t = useTranslations("notification.sendTest");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const channelName = (channel: string): string => {
    const key = /mail/i.test(channel) ? "email" : /app|notif|in_?app/i.test(channel) ? "app" : null;
    return key === null ? channel : t(`channel.${key}`);
  };
  return (
    <Button
      variant="secondary"
      loading={pending}
      disabled={disabled}
      onClick={() => {
        start(async () => {
          const result = await sendTestNotificationAction(id);
          if (result.ok) {
            const names = [...new Set(result.channels.map(channelName))];
            toast({
              tone: "success",
              title: t("done"),
              description:
                names.length === 0 ? undefined : t("via", { channels: format.list(names) }),
            });
            return;
          }
          toast({ tone: "danger", title: t(`error.${result.error}`) });
        });
      }}
    >
      {t("action")}
    </Button>
  );
}
