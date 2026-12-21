"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button, Dialog } from "@/components/ui";
import {
  destinationName,
  isAddressProblem,
  problemOf,
  type DestinationView,
  type WebhooksView,
} from "../rules";
import { TestResult } from "./test-result";
import { useTest } from "./use-test";

/** "Send a test" of a destination that exists: it stays on the screen until it is read, with the way to fix it. */
export function TestDialog({
  destination,
  limits,
  platform,
  onEdit,
  onEnded,
  onClose,
}: {
  destination: DestinationView;
  limits: WebhooksView["limits"];
  platform: boolean;
  onEdit: () => void;
  /** A test ended: the card may say another state. */
  onEnded: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("webhooks.test");
  const { state, run } = useTest(platform);
  const started = useRef(false);
  const send = () => void run(destination.id).then(onEnded);
  useEffect(() => {
    // Opening it sends the test: once, also when React mounts twice in development
    if (started.current) return;
    started.current = true;
    void run(destination.id).then(onEnded);
  }, [destination.id, onEnded, run]);

  const failed = state.phase === "done" && state.delivery.status !== "succeeded";
  const sending = state.phase === "idle" || state.phase === "sending";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title", { name: destinationName(destination) })}
      className="max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("close")}
          </Button>
          {failed && isAddressProblem(problemOf(state.delivery)) ? (
            <Button variant="secondary" onClick={onEdit}>
              {t("fix")}
            </Button>
          ) : null}
          <Button variant="primary" onClick={send} disabled={sending} data-testid="webhook-again">
            {t("again")}
          </Button>
        </>
      }
    >
      <TestResult state={state} destination={destination} limits={limits} />
    </Dialog>
  );
}
