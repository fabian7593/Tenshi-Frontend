import { z } from "zod";

/*
  The rules of the upload tray (spec 130, d5), without the browser or the backend so they can be tested: what an upload
  in the tray is, how big each part is, what is kept across a reload, and when the tray closes by itself.
*/

/** The id tus gives an upload (the end of its address). */
export const TUS_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** The largest part the browser sends in one request through the web (well under what a proxy reads into memory). */
export const MAX_PART_BYTES = 4 * 1024 * 1024;

/** How long a tray where everything finished stays on screen before it closes by itself. */
export const CLOSE_AFTER_MS = 4000;

/** Where the tray keeps the unfinished uploads of this browser, so a reload does not lose them. */
export const SAVED_KEY = "tenshi.uploads";

/**
 * - uploading: its parts are on their way;
 * - paused: the person paused it (or the connection dropped); it continues where it stopped;
 * - needs-file: after a reload the browser no longer has the file: the person chooses it again to continue;
 * - done / failed.
 */
export type TrayState = "uploading" | "paused" | "needs-file" | "done" | "failed";

/** Why an upload failed, in words the tray has a text for. */
/** failed: it did not arrive (the connection); refused: it arrived and the screen that sent it says why it could not be used. */
export type TrayProblem = "too-big" | "off" | "gone" | "failed" | "refused";

export interface TrayItem {
  key: string;
  name: string;
  size: number;
  /** Bytes the server confirmed. */
  sent: number;
  /** Bytes of the part on its way (its progress), not confirmed yet. */
  sending: number;
  state: TrayState;
  /** The id tus gave it (null until it is created, and for the uploads the tray only follows). */
  tusId: string | null;
  /** It can be paused and resumed (the tray sends it); false: another screen sends it, the tray only shows it. */
  resumable: boolean;
  problem: TrayProblem | null;
}

/** The size of each part: what the backend takes in one part, never more than MAX_PART_BYTES. */
export function partBytesOf(backendChunk: number): number {
  if (!Number.isFinite(backendChunk) || backendChunk <= 0) return MAX_PART_BYTES;
  return Math.max(64 * 1024, Math.min(MAX_PART_BYTES, Math.floor(backendChunk)));
}

/** How far it is, 0 to 100 (null: the size is not known, the bar moves without a number). */
export function percentOf(
  item: Pick<TrayItem, "sent" | "sending" | "size" | "state">,
): number | null {
  if (item.state === "done") return 100;
  if (item.size <= 0) return null;
  return Math.min(99, Math.floor(((item.sent + item.sending) * 100) / item.size));
}

/** The person chose the same file again (after a reload): same name and same size. */
export function isSameFile(
  item: Pick<TrayItem, "name" | "size">,
  file: { name: string; size: number },
) {
  return item.name === file.name && item.size === file.size;
}

/** Everything in the tray ended well: it may close by itself. */
export function allDone(items: readonly TrayItem[]): boolean {
  return items.length > 0 && items.every((item) => item.state === "done");
}

const savedItem = z.object({
  key: z.string().min(1).max(80),
  name: z.string().min(1).max(300),
  size: z.number().int().min(1),
  sent: z.number().int().min(0),
  state: z.enum(["uploading", "paused", "needs-file"]),
  tusId: z.string().regex(TUS_ID),
});

/** What is kept in the browser: only the unfinished uploads the tray sends itself (never a file, only its name and size). */
export function toSaved(items: readonly TrayItem[]): string {
  const kept = items
    .filter((item) => item.resumable && item.tusId !== null)
    .filter(
      (item) =>
        item.state === "uploading" || item.state === "paused" || item.state === "needs-file",
    )
    .map(({ key, name, size, sent, state, tusId }) => ({ key, name, size, sent, state, tusId }));
  return JSON.stringify(kept);
}

/**
 * The uploads kept by an earlier page: the browser no longer has their files, so each one waits for the person to
 * choose its file again (or to cancel it). Anything that does not read well is dropped.
 */
export function fromSaved(text: string | null): TrayItem[] {
  if (text === null) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).flatMap((entry) => {
    const parsed = savedItem.safeParse(entry);
    if (!parsed.success) return [];
    const item = parsed.data;
    return [
      {
        ...item,
        sent: Math.min(item.sent, item.size),
        sending: 0,
        state: "needs-file" as const,
        resumable: true,
        problem: null,
      },
    ];
  });
}
