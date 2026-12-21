"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ConfirmDialog, IconButton } from "@/components/ui";
import { allDone, CLOSE_AFTER_MS, type TrayItem } from "../rules";
import { cancelUpload } from "../tray-engine";
import { clearDone, useTray } from "../tray-store";
import { TrayRow } from "./tray-row";

/**
 * The upload tray (spec 130, d5): in a corner while files go up, one row per file with its progress and Pause, Resume
 * and Cancel. It comes back after a reload with what did not finish, and closes by itself when everything is uploaded.
 * There is no "Files" screen for people: an upload lives where it was started (an import, a logo, a file of the AI).
 */
export function UploadTray() {
  const t = useTranslations("uploads.tray");
  const items = useTray();
  const [open, setOpen] = useState(true);
  const [canceling, setCanceling] = useState<TrayItem | null>(null);
  const finished = allDone(items);
  const working = items.filter((item) => item.state === "uploading").length;

  // Everything is uploaded: the tray says so for a moment, then closes by itself
  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(clearDone, CLOSE_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [finished]);

  // Leaving the page stops what is on its way: the browser asks first
  useEffect(() => {
    if (working === 0) return;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    return () => {
      window.removeEventListener("beforeunload", ask);
    };
  }, [working]);

  if (items.length === 0) return null;
  const title = finished
    ? t("allDone")
    : working > 0
      ? t("uploading", { count: working })
      : t("title");

  return (
    <section
      aria-label={t("title")}
      className="fixed inset-x-3 bottom-20 z-40 rounded-lg border border-border bg-surface shadow-lg sm:inset-x-auto sm:end-4 sm:bottom-4 sm:w-96"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 className="text-sm font-semibold" aria-live="polite">
          {title}
        </h2>
        <IconButton
          label={open ? t("hide") : t("show")}
          variant="ghost"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
        </IconButton>
      </div>
      {open ? (
        <ul className="max-h-[50vh] divide-y divide-border overflow-y-auto px-4">
          {items.map((item) => (
            <TrayRow key={item.key} item={item} onCancel={setCanceling} />
          ))}
        </ul>
      ) : null}
      <ConfirmDialog
        open={canceling !== null}
        onOpenChange={(next) => {
          if (!next) setCanceling(null);
        }}
        title={t("cancelTitle")}
        description={t("cancelBody", { name: canceling?.name ?? "" })}
        confirmLabel={t("cancelConfirm")}
        cancelLabel={t("cancelKeep")}
        confirmVariant="danger"
        onConfirm={() => {
          if (canceling !== null) void cancelUpload(canceling.key);
          setCanceling(null);
        }}
      />
    </section>
  );
}
