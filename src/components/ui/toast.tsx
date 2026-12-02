"use client";

import * as ToastPrimitive from "@radix-ui/react-toast";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { cn } from "./cn";

export interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone: "info" | "success" | "danger";
}

let toasts: readonly ToastMessage[] = [];
let counter = 0;
const listeners = new Set<() => void>();

const emit = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

/** Shows a toast from anywhere in the browser code (a Server Action answered, a save failed). */
export function toast(
  message: Omit<ToastMessage, "id" | "tone"> & { tone?: ToastMessage["tone"] },
): void {
  counter += 1;
  toasts = [...toasts, { tone: "info", ...message, id: counter }];
  emit();
}

function dismiss(id: number): void {
  toasts = toasts.filter((item) => item.id !== id);
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => toasts;
const emptyServer: readonly ToastMessage[] = [];

const tones = {
  info: "border-border",
  success: "border-success/50",
  danger: "border-danger/60",
} as const;

/** Mount once near the root: it draws the queue of `toast()` calls and announces each one politely. */
export function Toaster() {
  const t = useTranslations("ui");
  const items = useSyncExternalStore(subscribe, snapshot, () => emptyServer);
  return (
    <ToastPrimitive.Provider swipeDirection="right" duration={6000} label={t("notifications")}>
      {items.map((item) => (
        <ToastPrimitive.Root
          key={item.id}
          onOpenChange={(open) => {
            if (!open) dismiss(item.id);
          }}
          className={cn(
            "grid grid-cols-[1fr_auto] items-start gap-3 rounded-md border bg-surface p-3.5 shadow-pop animate-[tw-pop-in_var(--duration)_var(--ease)]",
            tones[item.tone],
          )}
        >
          <div className="flex flex-col gap-0.5">
            <ToastPrimitive.Title className="text-sm font-semibold">
              {item.title}
            </ToastPrimitive.Title>
            {item.description === undefined ? null : (
              <ToastPrimitive.Description className="text-[13px] text-muted">
                {item.description}
              </ToastPrimitive.Description>
            )}
          </div>
          <ToastPrimitive.Close
            aria-label={t("close")}
            className="grid size-8 place-items-center rounded-sm text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2"
          >
            <X className="size-4" aria-hidden="true" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="fixed bottom-20 end-4 z-[60] m-0 flex w-[min(24rem,calc(100vw-2rem))] list-none flex-col gap-2 p-0 outline-none md:bottom-4" />
    </ToastPrimitive.Provider>
  );
}
