import { randomUUID } from "node:crypto";
import { messageOf } from "./envelope";
import { err, ok, type Result } from "../result";
import { VISITOR_IP_HEADERS, visitorHeaders, type Visitor } from "./visitor-ip";
import type { ApiError, Output, RequestOptions } from "./types";
import type { z } from "zod";

export type HttpApiError = Extract<ApiError, { kind: "http" }>;

export const DEFAULT_MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

export interface TenshiClientOptions {
  /** Address of the backend, without a trailing slash. */
  baseUrl: string;
  /** Sent as `x-api-key` on every call. */
  apiKey: string;
  /** Default deadline of a call. */
  timeoutMs: number;
  /** Largest answer read; a bigger one is an `invalid_response`. */
  maxResponseBytes?: number;
  /**
   * Told of EVERY refused call (an `http` error), before the caller gets it. This is the one place that sees a `402` or a
   * quota `429` of any call of any screen (`needOf`); the server wires it to leave a note for the browser.
   */
  onHttpError?: (error: HttpApiError) => void | Promise<void>;
  /**
   * The key shared with the backend (`SERVER.TRUSTED_CLIENT_IP.PROXY_KEY`). With it the IP of the visitor goes as
   * `x-client-ip` plus `x-proxy-key`; without it, as `x-forwarded-for`. Server only: it never reaches the browser.
   */
  trustedProxyKey?: string;
  /**
   * Who is asking: the IP and the browser of the person. Every call made for a person carries them, or the audit and the
   * list of sessions would only show this server; a page drawn once for everybody has nobody to read.
   */
  visitor?: () => Promise<Visitor>;
  /** For tests. */
  fetch?: typeof fetch;
  /** For tests. */
  generateRequestId?: () => string;
}

export interface TenshiClient {
  request<S extends z.ZodType | undefined = undefined>(
    options: RequestOptions<S>,
  ): Promise<Result<Output<S>, ApiError>>;
}

/** Headers the client owns: a caller can never replace the key, the token, the request id or the IP of the visitor. */
const PROTECTED_HEADERS = new Set<string>([
  "x-api-key",
  "authorization",
  "x-request-id",
  ...VISITOR_IP_HEADERS,
]);
const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;
/** What a key of idempotency may be: the one the web makes (a UUID) and anything alike. */
export const IDEMPOTENCY_KEY = /^[A-Za-z0-9._-]{8,64}$/;

/** Builds the absolute URL, refusing any path that could leave the backend (SSRF defense). */
export function buildUrl(
  baseUrl: string,
  path: string,
  query: RequestOptions["query"],
): URL | null {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    /[\u0000-\u001f]/.test(path)
  ) {
    return null;
  }
  if (path.split("/").some((segment) => segment === ".." || segment === ".")) return null;
  const base = new URL(baseUrl);
  const basePath = base.pathname.replace(/\/+$/, "");
  const url = new URL(`${base.origin}${basePath}${path}`);
  if (url.origin !== base.origin) return null;
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(name, String(value));
  }
  return url;
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds) : null;
}

/** Reads the body up to the limit; returns null when it is bigger. */
async function readLimited(response: Response, limit: number): Promise<string | null> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    await response.body?.cancel();
    return null;
  }
  if (response.body === null) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** Reads the body as bytes up to the limit; returns null when it is bigger. */
async function readBytesLimited(response: Response, limit: number): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    await response.body?.cancel();
    return null;
  }
  if (response.body === null) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

export function createTenshiClient(options: TenshiClientOptions): TenshiClient {
  const doFetch = options.fetch ?? fetch;
  const newId = options.generateRequestId ?? randomUUID;
  const maxBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;

  async function request<S extends z.ZodType | undefined = undefined>(
    call: RequestOptions<S>,
  ): Promise<Result<Output<S>, ApiError>> {
    const requestId =
      call.requestId !== undefined && REQUEST_ID.test(call.requestId) ? call.requestId : newId();
    const url = buildUrl(options.baseUrl, call.path, call.query);
    if (url === null) {
      return err({
        kind: "invalid_response",
        requestId,
        message: "the path is not a valid backend path",
        status: null,
      });
    }
    const timeoutMs = call.timeoutMs ?? options.timeoutMs;
    const headers = new Headers({
      accept: "application/json",
      "x-api-key": options.apiKey,
      "x-request-id": requestId,
    });
    if (call.accessToken !== undefined) headers.set("authorization", `Bearer ${call.accessToken}`);
    const { accessToken, clientIp } = call;
    const known = accessToken !== undefined || clientIp !== undefined;
    const from = { ...(known ? await options.visitor?.() : {}), ...(clientIp && { ip: clientIp }) };
    for (const [name, value] of Object.entries(visitorHeaders(from, options.trustedProxyKey)))
      headers.set(name, value);
    if (call.idempotencyKey !== undefined && IDEMPOTENCY_KEY.test(call.idempotencyKey))
      headers.set("idempotency-key", call.idempotencyKey);
    if (call.body !== undefined && call.formData === undefined)
      headers.set("content-type", "application/json");
    for (const [name, value] of Object.entries(call.headers ?? {})) {
      if (!PROTECTED_HEADERS.has(name.toLowerCase())) headers.set(name, value);
    }
    if (call.binary === true) headers.set("accept", "*/*");

    // A live answer may last longer than any deadline: for it the deadline only covers the wait for the headers
    const waiting = call.stream === true ? new AbortController() : null;
    const timer =
      waiting === null
        ? null
        : setTimeout(() => {
            waiting.abort();
          }, timeoutMs);
    const deadline = waiting?.signal ?? AbortSignal.timeout(timeoutMs);
    const signal = call.signal ? AbortSignal.any([deadline, call.signal]) : deadline;

    let response: Response;
    try {
      response = await doFetch(url, {
        method: call.method ?? "GET",
        headers,
        // A file goes as multipart (the runtime writes the boundary); everything else is JSON
        body:
          call.formData !== undefined
            ? call.formData
            : call.rawBody !== undefined
              ? (call.rawBody as BodyInit)
              : call.body === undefined
                ? undefined
                : JSON.stringify(call.body),
        redirect: call.redirect ?? "error",
        cache: "no-store",
        signal,
      });
    } catch (cause) {
      if (timer !== null) clearTimeout(timer);
      if (deadline.aborted) return err({ kind: "timeout", requestId, timeoutMs });
      const message = cause instanceof Error ? cause.name : "network error";
      return err({ kind: "network", requestId, message });
    }
    if (timer !== null) clearTimeout(timer);

    // A live answer: its body is handed over unread (the caller reads it as it comes, and its signal stops it)
    if (call.stream === true && response.ok) {
      if (response.body === null) {
        return err({
          kind: "invalid_response",
          requestId,
          message: "the live answer has no body",
          status: response.status,
        });
      }
      return ok({
        body: response.body,
        contentType: response.headers.get("content-type") ?? "",
      } as Output<S>);
    }

    if (call.redirect === "manual" && response.status >= 301 && response.status <= 308) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (location === null || !/^https?:\/\//i.test(location)) {
        return err({
          kind: "invalid_response",
          requestId,
          message: "the redirect has no usable address",
          status: response.status,
        });
      }
      return ok({ redirect: location } as Output<S>);
    }

    if (call.headersOnly === true && response.ok) {
      await response.body?.cancel();
      return ok({
        status: response.status,
        location: response.headers.get("location"),
        offset: response.headers.get("upload-offset"),
      } as Output<S>);
    }

    // A file (a PDF): the bytes of a good answer are handed over as they are; an error answer is read as text below
    if (call.binary === true && response.ok) {
      try {
        const bytes = await readBytesLimited(response, call.maxResponseBytes ?? maxBytes);
        if (bytes === null)
          return err({
            kind: "invalid_response",
            requestId,
            message: "the answer is too big",
            status: response.status,
          });
        return ok({
          bytes,
          contentType: response.headers.get("content-type") ?? "application/octet-stream",
          disposition: response.headers.get("content-disposition"),
        } as Output<S>);
      } catch {
        if (deadline.aborted) return err({ kind: "timeout", requestId, timeoutMs });
        return err({ kind: "network", requestId, message: "the answer could not be read" });
      }
    }

    let text: string | null;
    try {
      text = await readLimited(response, maxBytes);
    } catch {
      if (deadline.aborted) return err({ kind: "timeout", requestId, timeoutMs });
      return err({ kind: "network", requestId, message: "the answer could not be read" });
    }
    if (text === null) {
      return err({
        kind: "invalid_response",
        requestId,
        message: "the answer is too big",
        status: response.status,
      });
    }

    let json: unknown = null;
    let isJson = false;
    if (text !== "") {
      try {
        json = JSON.parse(text);
        isJson = true;
      } catch {
        isJson = false;
      }
    }

    if (!response.ok) {
      const refused: HttpApiError = {
        kind: "http",
        status: response.status,
        requestId,
        message: messageOf(json),
        retryAfter: parseRetryAfter(response.headers.get("retry-after")),
        body: json,
      };
      try {
        await options.onHttpError?.(refused);
      } catch {
        // A hook that fails never changes what the caller gets
      }
      return err(refused);
    }
    if (!isJson) {
      return err({
        kind: "invalid_response",
        requestId,
        message: "the answer is not JSON",
        status: response.status,
      });
    }
    if (call.schema === undefined) return ok(json as Output<S>);
    const parsed = call.schema.safeParse(json);
    if (!parsed.success) {
      return err({
        kind: "invalid_response",
        requestId,
        message: `the answer does not match the contract (${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")})`,
        status: response.status,
      });
    }
    return ok(parsed.data as Output<S>);
  }

  return { request };
}
