"use client";

import { changeUploadAction, createUploadAction } from "./actions/uploads";
import { isSameFile, type TrayItem } from "./rules";
import { addItem, itemOf, newKey, removeItem, updateItem } from "./tray-store";

/*
  How the tray sends a file: it creates the upload (an action of the web), then sends it in parts through the web
  (`PATCH /uploads/files/{id}`), each part with its progress. Pause stops the part on its way and tells the backend;
  resume asks the backend where it stopped and goes on from there. After a reload the person chooses the file again.
*/

const files = new Map<string, File>();
const parts = new Map<string, number>();
const requests = new Map<string, XMLHttpRequest>();

type PartAnswer = { ok: true; offset: number } | { ok: false; aborted: boolean; status: number };

/** Sends one part with its progress; resolves when the server answered (or the part was stopped). */
function sendPart(key: string, id: string, offset: number, part: Blob): Promise<PartAnswer> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    requests.set(key, request);
    request.open("PATCH", `/uploads/files/${encodeURIComponent(id)}`);
    request.setRequestHeader("x-upload-offset", String(offset));
    request.setRequestHeader("content-type", "application/octet-stream");
    request.upload.onprogress = (event) => {
      if (itemOf(key)?.state === "uploading") updateItem(key, { sending: event.loaded });
    };
    const fail = (aborted: boolean) => () => {
      resolve({ ok: false, aborted, status: request.status });
    };
    request.onerror = fail(false);
    request.ontimeout = fail(false);
    request.onabort = fail(true);
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        try {
          const body = JSON.parse(request.responseText) as { offset?: unknown };
          if (typeof body.offset === "number") {
            resolve({ ok: true, offset: body.offset });
            return;
          }
        } catch {
          // Read below as a failure
        }
      }
      resolve({ ok: false, aborted: false, status: request.status });
    };
    request.timeout = 120_000;
    request.send(part);
  });
}

/** Sends the parts of [key] from where it is until the end, while it is "uploading". */
async function run(key: string): Promise<void> {
  const file = files.get(key);
  let item = itemOf(key);
  if (file === undefined || item === null || item.tusId === null) return;
  const partBytes = parts.get(key) ?? 4 * 1024 * 1024;
  // Offset conflicts in a row: a server that keeps answering another offset is not asked forever
  let conflicts = 0;
  while (item !== null && item.state === "uploading" && item.sent < item.size) {
    const end = Math.min(item.size, item.sent + partBytes);
    const answer = await sendPart(key, item.tusId ?? "", item.sent, file.slice(item.sent, end));
    requests.delete(key);
    if (!answer.ok) {
      // Stopped by pause or cancel: they already changed it
      if (answer.aborted) return;
      // Another offset on the server (a part arrived twice): ask where it is, then go on
      if (answer.status === 409 && conflicts < 3) {
        conflicts += 1;
        const where = await changeUploadAction(item.tusId, "resume");
        if (where.ok) {
          updateItem(key, { sent: where.value.received, sending: 0 });
          item = itemOf(key);
          continue;
        }
      }
      const problem =
        answer.status === 413
          ? "too-big"
          : answer.status === 404 || answer.status === 410
            ? "gone"
            : "failed";
      // The connection dropped: it stays paused, ready to go on; anything else failed
      if (answer.status === 0) updateItem(key, { state: "paused", sending: 0 });
      else updateItem(key, { state: "failed", problem, sending: 0 });
      return;
    }
    conflicts = 0;
    updateItem(key, { sent: answer.offset, sending: 0 });
    item = itemOf(key);
  }
  if (item !== null && item.state === "uploading" && item.sent >= item.size) {
    updateItem(key, { state: "done" });
    files.delete(key);
  }
}

/**
 * Starts the upload of [file] in the tray and answers its key (a screen follows it with `useTray`, and reads its
 * `tusId` when it is done: an import, for example).
 */
export function startUpload(file: File): string {
  const key = newKey();
  const item: TrayItem = {
    key,
    name: file.name.slice(0, 300) || "file",
    size: file.size,
    sent: 0,
    sending: 0,
    state: "uploading",
    tusId: null,
    resumable: true,
    problem: null,
  };
  addItem(item);
  void begin(key, file);
  return key;
}

/** Creates the upload in the backend, then sends its parts. */
async function begin(key: string, file: File): Promise<void> {
  const created = await createUploadAction({
    name: file.name.slice(0, 300) || "file",
    size: file.size,
    type: file.type,
  });
  if (!created.ok) {
    updateItem(key, { state: "failed", problem: created.problem });
    return;
  }
  // Canceled while it was being created: the backend deletes it
  if (itemOf(key) === null) {
    await changeUploadAction(created.value.id, "cancel");
    return;
  }
  files.set(key, file);
  parts.set(key, created.value.partBytes);
  updateItem(key, { tusId: created.value.id });
  await run(key);
}

/** Pauses an upload of the tray: the part on its way stops, and the backend keeps what arrived. */
export async function pauseUpload(key: string): Promise<void> {
  const item = itemOf(key);
  if (item?.state !== "uploading" || item.tusId === null) return;
  updateItem(key, { state: "paused", sending: 0 });
  requests.get(key)?.abort();
  await changeUploadAction(item.tusId, "pause");
}

/** Goes on from where the backend stopped (it needs the file of this page: after a reload, `chooseFileAgain`). */
export async function resumeUpload(key: string): Promise<void> {
  const item = itemOf(key);
  if (item === null || item.tusId === null || !files.has(key)) return;
  updateItem(key, { state: "uploading", problem: null });
  const where = await changeUploadAction(item.tusId, "resume");
  if (!where.ok) {
    updateItem(key, { state: "failed", problem: where.problem });
    return;
  }
  updateItem(key, { sent: where.value.received, sending: 0 });
  void run(key);
}

/** After a reload: the person chose the file again; it goes on if it is the same one. Answers false when it is not. */
export async function chooseFileAgain(key: string, file: File): Promise<boolean> {
  const item = itemOf(key);
  if (item === null || !isSameFile(item, file)) return false;
  files.set(key, file);
  await resumeUpload(key);
  return true;
}

/** Cancels an upload: the part on its way stops and the backend deletes what arrived. */
export async function cancelUpload(key: string): Promise<void> {
  const item = itemOf(key);
  if (item === null) return;
  requests.get(key)?.abort();
  removeItem(key);
  files.delete(key);
  if (item.tusId !== null && item.resumable) await changeUploadAction(item.tusId, "cancel");
}

/** Takes a failed or finished upload out of the tray. */
export function dismissUpload(key: string): void {
  files.delete(key);
  removeItem(key);
}
