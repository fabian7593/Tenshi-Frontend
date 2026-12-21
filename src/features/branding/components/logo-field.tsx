"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button, InlineAlert, Progress } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { formatBytes } from "@/lib/i18n/format";
import { trackUpload } from "@/features/uploads";
import { isUploadsOff, logoProblemOf } from "../rules";
import type { BrandState, BrandingView } from "../schemas";

type Notice = { tone: "success" | "danger"; text: string } | null;

/** Sends the file to the route of this web (`/org/brand/logo`), which passes it on with the token of the session. */
function sendLogo(
  file: File,
  onProgress: (percent: number) => void,
): Promise<{ ok: true } | { ok: false; view: ErrorView | null }> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/org/brand/logo");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    request.onerror = () => {
      resolve({ ok: false, view: null });
    };
    request.ontimeout = request.onerror;
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve({ ok: true });
        return;
      }
      try {
        const body = JSON.parse(request.responseText) as { view?: ErrorView };
        resolve({ ok: false, view: body.view ?? null });
      } catch {
        resolve({ ok: false, view: null });
      }
    };
    request.timeout = 60_000;
    const form = new FormData();
    form.append("file", file, file.name);
    request.send(form);
  });
}

/** The logo: what is there now, the limits in words, "Choose" with progress, and "Remove". */
export function LogoField({
  view,
  name,
  canEdit,
  remove,
}: {
  view: BrandingView;
  name: string;
  canEdit: boolean;
  remove: () => Promise<BrandState>;
}) {
  const t = useTranslations("branding.logo");
  const errors = useErrorText();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();
  const size = formatBytes(view.limits.logoMaxBytes, useLocale());
  const busy = progress !== null || pending;

  const choose = async (file: File | undefined) => {
    if (file === undefined) return;
    const problem = logoProblemOf(file, view.limits);
    if (problem !== null) {
      setNotice({
        tone: "danger",
        text: problem === "size" ? t("tooBig", { size }) : t("wrongType"),
      });
      return;
    }
    setNotice(null);
    setProgress(0);
    // The upload tray shows it while it goes up (spec 130, d5)
    const tracked = trackUpload(file);
    const result = await sendLogo(file, (percent) => {
      setProgress(percent);
      tracked.progress(percent / 100);
    });
    tracked.finish(result.ok);
    setProgress(null);
    if (result.ok) {
      setNotice({ tone: "success", text: t("saved") });
      router.refresh();
    } else if (result.view === null) setNotice({ tone: "danger", text: t("failed") });
    else
      setNotice({
        tone: "danger",
        text: isUploadsOff(result.view) ? t("uploadsOff") : errors.text(result.view),
      });
  };

  const removeLogo = () => {
    startTransition(async () => {
      const result = await remove();
      if (result.ok === true) {
        setNotice({ tone: "success", text: t("removed") });
        router.refresh();
      } else setNotice({ tone: "danger", text: errors.text(result.view) });
    });
  };

  return (
    <div className="flex flex-col gap-3" data-testid="logo-field">
      <div className="flex items-center gap-4">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-2">
          {view.logo === null || view.logo.src === "" ? (
            <span className="px-2 text-center text-xs text-muted">{t("none")}</span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={view.logo.src}
              alt={t("alt", { name })}
              className="size-full object-contain"
              data-testid="logo-current"
            />
          )}
        </div>
        {canEdit && view.uploadsAvailable ? (
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept={view.limits.logoTypes.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              data-testid="logo-input"
              onChange={(event) => {
                void choose(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <ImagePlus aria-hidden="true" />
              {view.logo === null ? t("choose") : t("change")}
            </Button>
            {view.logo === null ? null : (
              <Button type="button" variant="ghost" disabled={busy} onClick={removeLogo}>
                <Trash2 aria-hidden="true" />
                {t("remove")}
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <p className="m-0 text-[13px] text-muted">
        {t("hint", {
          size,
          min: view.limits.logoMinPixels,
          max: view.limits.logoMaxPixels,
        })}
      </p>
      {canEdit && !view.uploadsAvailable ? (
        <InlineAlert tone="warning">{t("uploadsOff")}</InlineAlert>
      ) : null}
      {progress === null ? null : <Progress label={t("uploading")} value={progress} showValue />}
      {notice === null ? null : <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert>}
    </div>
  );
}
