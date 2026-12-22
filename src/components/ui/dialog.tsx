"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./button";
import { cn } from "./cn";
import { Field } from "./field";
import { Input } from "./input";

export interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Element that opens the dialog (optional when it is controlled). */
  trigger?: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** The person has to press one of its buttons: no cross, and Escape or a click outside do nothing. */
  mustChoose?: boolean;
}

const FIRST_FIELD = [
  "input:not([type=hidden])",
  "textarea",
  "select",
  "[role=combobox]",
  "[role=radio]",
]
  .map((selector) => `${selector}:not(:disabled)`)
  .join(", ");

/** A centered window over the page. Focus is trapped, Escape closes it and focus returns to the trigger. */
export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
  className,
  mustChoose = false,
}: DialogProps) {
  const t = useTranslations("ui");
  // A dialog opened by state, without a trigger, gives the focus back to what had it before (a trigger does it by itself)
  const opener = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger === undefined ? null : (
        <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      )}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay animate-[tw-fade-in_var(--duration)_var(--ease)]" />
        <DialogPrimitive.Content
          {...(description === undefined ? { "aria-describedby": undefined } : {})}
          {...(mustChoose ? { role: "alertdialog" } : {})}
          ref={content}
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            // The first field gets the focus, not the (i) next to its label: the person types at once,
            // and Escape closes the window instead of a note that opened by itself
            const field = content.current?.querySelector<HTMLElement>(FIRST_FIELD);
            if (field === null || field === undefined) return;
            event.preventDefault();
            field.focus();
            // What it already says is selected, as the focus Radix gives by itself: typing writes over it
            if (field instanceof HTMLInputElement) field.select();
          }}
          onCloseAutoFocus={(event) => {
            if (trigger !== undefined || opener.current === null || !opener.current.isConnected)
              return;
            event.preventDefault();
            opener.current.focus();
          }}
          className={cn(
            "fixed start-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-lg border border-border bg-surface p-6 shadow-pop rtl:translate-x-1/2",
            "animate-[tw-pop-in_var(--duration-slow)_var(--ease)]",
            className,
          )}
        >
          <div className={cn("flex flex-col gap-1.5", !mustChoose && "pe-8")}>
            <DialogPrimitive.Title className="font-display text-lg font-semibold">
              {title}
            </DialogPrimitive.Title>
            {description === undefined ? null : (
              <DialogPrimitive.Description className="text-sm text-muted">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          {children}
          {footer === undefined ? null : (
            <div className="flex flex-wrap justify-end gap-2">{footer}</div>
          )}
          {mustChoose ? null : (
            <DialogPrimitive.Close
              aria-label={t("close")}
              className="absolute end-3 top-3 grid size-9 place-items-center rounded-md text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2"
            >
              <X className="size-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export interface ConfirmDialogProps extends Omit<DialogProps, "footer"> {
  confirmLabel: string;
  cancelLabel: string;
  /** Called with the text typed (empty when there is no typed confirmation). */
  onConfirm: (typed: string) => void;
  confirmVariant?: ButtonProps["variant"];
  pending?: boolean;
  /**
   * Typed confirmation for what cannot be undone: the confirm button stays off until the person types exactly this
   * text (for example their email, or the name of what is deleted).
   */
  confirmText?: string;
  /** Shown above the box of the typed confirmation or after the description (for example a failed attempt). */
  error?: ReactNode;
}

/** Asks before something that cannot be undone easily; with `confirmText` it asks to type it. */
export function ConfirmDialog({
  confirmLabel,
  cancelLabel,
  onConfirm,
  confirmVariant = "danger",
  pending = false,
  onOpenChange,
  confirmText,
  error,
  children,
  ...props
}: ConfirmDialogProps) {
  const t = useTranslations("ui");
  const [typed, setTyped] = useState("");
  const allowed = confirmText === undefined || typed === confirmText;
  return (
    <Dialog
      {...props}
      onOpenChange={(next) => {
        if (!next) setTyped("");
        onOpenChange?.(next);
      }}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setTyped("");
              onOpenChange?.(false);
            }}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            loading={pending}
            disabled={!allowed}
            onClick={() => {
              onConfirm(typed);
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {confirmText === undefined ? null : (
        <Field label={t("typeToConfirm", { text: confirmText })}>
          {(control) => (
            <Input
              {...control}
              value={typed}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            />
          )}
        </Field>
      )}
      {error === undefined || error === null ? null : (
        <p role="alert" className="text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}
