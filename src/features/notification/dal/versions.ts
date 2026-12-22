import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { notificationWire } from "../schemas.generated";

/**
 * A version with the data of its texts typed (the contract says "a list"). Only a notice of the system brings it, with
 * `customized` and `editable`: in a notification somebody wrote the three are `null`.
 */
const versionWire = notificationWire.extend({
  variables: z.array(z.object({ name: z.string(), example: z.string() })).nullish(),
});
export type VersionRow = z.infer<typeof versionWire>;

/** `GET /Notification/versions?code=`: every version of a notification, the oldest first. */
export async function listVersions(
  session: SessionData,
  code: string,
): Promise<Result<VersionRow[], ApiError>> {
  const result = await tenshi().request({
    path: "/Notification/versions",
    accessToken: session.at,
    query: { code },
    schema: envelope(z.array(versionWire)),
  });
  return result.ok ? ok(result.value.data) : result;
}

/** The most rows one call gives. */
const PAGE = 100;

/** `GET /Notification/get_all`: every version of every notification, page by page (a platform has a few dozen notices). */
export async function listAllVersions(
  session: SessionData,
): Promise<Result<VersionRow[], ApiError>> {
  const rows: VersionRow[] = [];
  for (let page = 1; ; page += 1) {
    const result = await tenshi().request({
      path: "/Notification/get_all",
      accessToken: session.at,
      query: { page, size: PAGE, sort: "id", order: "asc" },
      schema: listEnvelope(versionWire),
    });
    if (!result.ok) return result;
    const { data, pagination } = result.value;
    rows.push(...data);
    if (data.length === 0 || rows.length >= (pagination?.total ?? 0)) return ok(rows);
  }
}

/**
 * `POST /Notification/add` with a code that exists and another language: writes its version in that language. The type, the
 * email template and "send by email" come from the notification, so they are not sent.
 */
export async function addVersion(
  session: SessionData,
  body: { code: string; language: string } & Record<string, unknown>,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/Notification/add",
    accessToken: session.at,
    body,
    schema: envelope(z.unknown()),
  });
  return result.ok ? ok(true) : result;
}

/** `POST /Notification/restore?id=`: the version of a notice goes out again with its original text. */
export async function restoreVersion(
  session: SessionData,
  id: string,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/Notification/restore",
    accessToken: session.at,
    query: { id },
    schema: envelope(z.unknown()),
  });
  return result.ok ? ok(true) : result;
}
