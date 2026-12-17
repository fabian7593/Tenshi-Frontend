import type { z } from "zod";

/** What went wrong in a call to Tenshi. The browser sees none of the details. */
export type ApiError =
  | {
      kind: "http";
      status: number;
      requestId: string;
      /** Message of the backend envelope (`status.message`), when it had one. */
      message: string | null;
      /** Seconds from `Retry-After`, when present (429). */
      retryAfter: number | null;
      /** Parsed body of the error answer (untrusted); null when it was not JSON. */
      body: unknown;
    }
  | { kind: "timeout"; requestId: string; timeoutMs: number }
  | { kind: "network"; requestId: string; message: string }
  | { kind: "invalid_response"; requestId: string; message: string; status: number | null };

export type ApiErrorKind = ApiError["kind"];

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestOptions<S extends z.ZodType | undefined = undefined> {
  method?: HttpMethod;
  /** Path starting with "/" (for example "/me/context"). */
  path: string;
  query?: Readonly<Record<string, string | number | boolean | undefined>>;
  /** JSON body. */
  body?: unknown;
  /** A file to send as `multipart/form-data` (the body is then this, not JSON). */
  formData?: FormData;
  /** Raw bytes to send as they are (a resumable upload chunk); `headers` carries the content type. */
  rawBody?: Uint8Array;
  /**
   * A good answer has no JSON body (a resumable upload answers 201 or 204 with headers): the Result carries
   * `{ status, location, offset }` and the body is not read. An error answer is read as always.
   */
  headersOnly?: boolean;
  /** Extra request headers (the resumable upload protocol); never the key or the token. */
  headers?: Readonly<Record<string, string>>;
  /**
   * The answer is a file (a PDF): a good answer is returned as `{ bytes, contentType, disposition }` and is not read as
   * JSON. An error answer is read as always.
   */
  binary?: boolean;
  /** The largest answer of this call, when it is a file bigger than the client takes by itself. */
  maxResponseBytes?: number;
  /**
   * The answer is live (Server-Sent Events, the chat of the AI): a good answer is returned as `{ body, contentType }` and
   * is not read here; the deadline only covers the wait for its headers, so a long answer is never cut. An error answer is
   * read as always.
   */
  stream?: boolean;
  /** Access token of the user, sent as Bearer. */
  accessToken?: string;
  /** IP of the visitor, forwarded in X-Forwarded-For so the backend limits per visitor. */
  clientIp?: string;
  /**
   * The `Idempotency-Key` of a call that must happen once (a purchase, a change of plan): the same key with the same
   * body answers the same result, so a retry after a timeout never repeats it. One key per attempt, made by the caller.
   */
  idempotencyKey?: string;
  /** Request id to follow the call end to end; one is generated when missing. */
  requestId?: string;
  /** Overrides the default deadline of the client. */
  timeoutMs?: number;
  /** Abort signal of the caller. */
  signal?: AbortSignal;
  /**
   * "manual": a redirect answer is not an error; the Result carries `{ redirect: <Location> }` (the start of a
   * social sign-in answers 302 to the provider). Default: any redirect is refused.
   */
  redirect?: "manual";
  /** When given, the JSON answer must match it (the Result then carries the parsed value). */
  schema?: S;
}

export type Output<S extends z.ZodType | undefined> = S extends z.ZodType ? z.output<S> : unknown;
