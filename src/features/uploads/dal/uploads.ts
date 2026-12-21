import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { errorViewOf } from "@/lib/api-error";
import { TUS_ID, type TrayProblem } from "../rules";

/*
  The uploads through the web (spec 130, d5): the tray of the browser never talks to the backend; these calls carry the
  token of the session. A big file goes in parts with the resumable upload protocol (tus): POST makes the upload, each
  PATCH sends a part, and pause, resume and cancel are plain calls of the backend.
*/

const TUS = { "tus-resumable": "1.0.0" } as const;

const settingsWire = z.object({
  chunk_size_bytes: z.number(),
  max_file_bytes: z.number(),
});

const headersWire = z.object({
  status: z.number(),
  location: z.string().nullable(),
  offset: z.string().nullable(),
});

const uploadWire = z.object({
  upload_id: z.string(),
  status: z.string(),
  bytes_received: z.number(),
  size: z.number().nullish(),
});

export interface UploadLimits {
  chunkBytes: number;
  maxFileBytes: number;
}

/** `GET /uploads/settings`: the size of a part and the largest file this person may upload. */
export async function uploadLimits(session: SessionData): Promise<Result<UploadLimits, ApiError>> {
  const result = await tenshi().request({
    path: "/uploads/settings",
    accessToken: session.at,
    schema: envelope(settingsWire),
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return {
    ok: true,
    value: { chunkBytes: data.chunk_size_bytes, maxFileBytes: data.max_file_bytes },
  };
}

const badAnswer = (message: string): ApiError => ({
  kind: "invalid_response",
  requestId: "",
  message,
  status: 200,
});

/** `POST /uploads/files`: a new upload of [file] (its bytes come later); answers the id tus gave it. */
export async function createTus(
  session: SessionData,
  file: { name: string; size: number; type: string },
): Promise<Result<string, ApiError>> {
  const label = (value: string) => Buffer.from(value, "utf8").toString("base64");
  const created = await tenshi().request({
    method: "POST",
    path: "/uploads/files",
    accessToken: session.at,
    headersOnly: true,
    headers: {
      ...TUS,
      "upload-length": String(file.size),
      "upload-metadata": `filename ${label(file.name)},filetype ${label(file.type || "application/octet-stream")}`,
    },
  });
  if (!created.ok) return created;
  const id = headersWire.safeParse(created.value).data?.location?.split("/").pop() ?? "";
  return TUS_ID.test(id)
    ? { ok: true, value: id }
    : { ok: false, error: badAnswer("the upload has no id") };
}

/** `PATCH /uploads/files/{id}`: one part, from [offset]; answers the new offset. */
export async function sendTusPart(
  session: SessionData,
  id: string,
  offset: number,
  bytes: Uint8Array,
): Promise<Result<number, ApiError>> {
  const sent = await tenshi().request({
    method: "PATCH",
    path: `/uploads/files/${id}`,
    accessToken: session.at,
    headersOnly: true,
    rawBody: bytes,
    headers: {
      ...TUS,
      "content-type": "application/offset+octet-stream",
      "upload-offset": String(offset),
    },
  });
  if (!sent.ok) return sent;
  const next = Number(headersWire.safeParse(sent.value).data?.offset ?? Number.NaN);
  // A server that does not say the new offset: the part arrived whole
  return { ok: true, value: Number.isSafeInteger(next) ? next : offset + bytes.byteLength };
}

/** `POST /uploads/{id}/pause|resume|cancel`: answers how many bytes the server has (where to continue). */
export async function changeUpload(
  session: SessionData,
  id: string,
  action: "pause" | "resume" | "cancel",
): Promise<Result<{ received: number; status: string }, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `/uploads/${id}/${action}`,
    accessToken: session.at,
    schema: envelope(uploadWire),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: { received: result.value.data.bytes_received, status: result.value.data.status },
  };
}

/** Why a call of the uploads failed, in words the tray has a text for. */
export const problemOf = (error: ApiError): TrayProblem => {
  const view = errorViewOf(error);
  if (view.reason === "uploads_off") return "off";
  if (error.kind === "http" && error.status === 413) return "too-big";
  if (view.kind === "notFound") return "gone";
  return "failed";
};
