"use client";

import { Loader2, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Progress } from "./progress";
import { cn } from "./cn";

export interface UploadItem {
  id: string;
  name: string;
  size: number;
  /** 0 to 100 while sending; `undefined` when not started. */
  progress?: number;
  error?: string;
}

export interface FileUploadProps {
  /** Text of the drop area ("Drag files here or choose"). */
  prompt: string;
  /** Short rule shown under it ("PDF or PNG, up to 5 MB"). */
  rules?: string;
  /** `accept` of the input: ".pdf,image/png". */
  accept?: string;
  /** Largest size in bytes. */
  maxBytes?: number;
  multiple?: boolean;
  /** Files already in the list (the page owns the state and the sending). */
  items: readonly UploadItem[];
  /** Called with the files that pass the checks. */
  onFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  removeLabel: (name: string) => string;
  /** Texts of the refusals. */
  tooBigText: (name: string) => string;
  wrongTypeText: (name: string) => string;
  /** The refusal of an empty file (0 bytes); without it an empty file is handed over like any other. */
  emptyText?: (name: string) => string;
  /** Formats a size in bytes ("1.2 MB"). */
  formatSize: (bytes: number) => string;
  disabled?: boolean;
  className?: string;
}

function accepted(file: File, accept: string | undefined): boolean {
  if (accept === undefined || accept.trim() === "") return true;
  return accept.split(",").some((raw) => {
    const rule = raw.trim().toLowerCase();
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
    if (rule.endsWith("/*")) return file.type.toLowerCase().startsWith(rule.slice(0, -1));
    return file.type.toLowerCase() === rule;
  });
}

/** Drag files or choose them; checks type and size before handing them over, and lists them with progress and errors. */
export function FileUpload({
  prompt,
  rules,
  accept,
  maxBytes,
  multiple = true,
  items,
  onFiles,
  onRemove,
  removeLabel,
  tooBigText,
  wrongTypeText,
  emptyText,
  formatSize,
  disabled = false,
  className,
}: FileUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);

  function take(list: FileList | null) {
    if (list === null || disabled) return;
    const ok: File[] = [];
    const bad: string[] = [];
    for (const file of Array.from(list)) {
      if (!accepted(file, accept)) bad.push(wrongTypeText(file.name));
      else if (file.size === 0 && emptyText !== undefined) bad.push(emptyText(file.name));
      else if (maxBytes !== undefined && file.size > maxBytes) bad.push(tooBigText(file.name));
      else ok.push(file);
    }
    setRefused(bad);
    if (ok.length > 0) onFiles(multiple ? ok : ok.slice(0, 1));
    if (input.current) input.current.value = "";
  }
  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files);
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Dropping is an extra way in: the button inside does the same for keyboard and screen readers. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => {
          setOver(false);
        }}
        onDrop={onDrop}
        className={cn(
          "relative flex flex-col items-center gap-2 rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors duration-[var(--duration)]",
          over ? "border-accent bg-accent-soft" : "border-border bg-surface-2",
          disabled ? "opacity-50" : "hover:border-accent hover:bg-surface-hover",
        )}
      >
        <UploadCloud className="size-7 text-muted" aria-hidden="true" />
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          className="min-h-11 cursor-pointer rounded-md px-3 text-sm font-semibold text-accent underline-offset-2 hover:underline active:bg-accent-soft disabled:cursor-not-allowed"
        >
          {prompt}
        </button>
        {rules === undefined ? null : <p className="m-0 text-[13px] text-muted">{rules}</p>}
        <input
          ref={input}
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          className="hidden"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(event) => {
            take(event.target.files);
          }}
          data-testid="file-upload-input"
        />
      </div>
      {refused.length === 0 ? null : (
        <ul
          role="alert"
          className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] font-medium text-danger"
        >
          {refused.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      {items.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-md border border-border bg-surface px-3 py-2"
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-medium">{item.name}</p>
                  <p className="m-0 text-[13px] text-muted">{formatSize(item.size)}</p>
                </div>
                {item.progress !== undefined && item.progress < 100 && item.error === undefined ? (
                  <Loader2 className="size-4 animate-spin text-muted" aria-hidden="true" />
                ) : null}
                <button
                  type="button"
                  aria-label={removeLabel(item.name)}
                  onClick={() => {
                    onRemove(item.id);
                  }}
                  className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
              {item.error === undefined && item.progress !== undefined ? (
                <Progress label={item.name} value={item.progress} showValue />
              ) : null}
              {item.error === undefined ? null : (
                <p role="alert" className="m-0 text-[13px] font-medium text-danger">
                  {item.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
