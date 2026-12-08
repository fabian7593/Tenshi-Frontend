import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { RealSettings } from "./config";
import { assertMatchesContract, type OpenApi } from "./schema";

/**
 * A client of the backend that does not go through the web: it sends the API key and the access token like the web does
 * and answers what the backend said, with nothing hidden. The tests use it to set up accounts quickly and to compare the
 * answers with the schemas of `contract/openapi.json` (the real backend, not a mock).
 */
export interface Answer {
  status: number;
  body: unknown;
}

export interface CallOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  token?: string;
  body?: unknown;
  /** A key makes a retry of the same payment the same payment. Without one, each call gets its own. */
  idempotencyKey?: string;
}

let cached: OpenApi | null = null;

/** The contract the web was built for (`contract/openapi.json`). */
export function loadContract(): OpenApi {
  cached ??= JSON.parse(
    readFileSync(fileURLToPath(new URL("../../contract/openapi.json", import.meta.url)), "utf8"),
  ) as OpenApi;
  return cached;
}

/** The part of a JSON body that the tests read, without trusting its shape. */
export function dig(value: unknown, ...keys: (string | number)[]): unknown {
  let current: unknown = value;
  for (const key of keys) {
    if (typeof current !== "object" || current === null) return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

export class Backend {
  constructor(private readonly settings: RealSettings) {}

  /** One call to the backend. Never throws on a status: the test decides what it expects. */
  async call(path: string, options: CallOptions = {}): Promise<Answer> {
    const headers: Record<string, string> = {
      accept: "application/json",
      "x-api-key": this.settings.apiKey,
    };
    if (options.token !== undefined) headers.authorization = `Bearer ${options.token}`;
    if (options.body !== undefined) headers["content-type"] = "application/json";
    if (options.method !== undefined && options.method !== "GET")
      headers["idempotency-key"] = options.idempotencyKey ?? randomUUID();
    const response = await fetch(`${this.settings.apiUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "manual",
    });
    const text = await response.text();
    let body: unknown = null;
    try {
      body = text === "" ? null : (JSON.parse(text) as unknown);
    } catch {
      body = text;
    }
    return { status: response.status, body };
  }

  /** The tokens of a sign-in. Fails with the status when the sign-in is refused (the body has no secret). */
  async signIn(email: string, password: string): Promise<{ access: string; refresh: string }> {
    const answer = await this.call("/auth/login", { method: "POST", body: { email, password } });
    const access = dig(answer.body, "data", "access_token");
    const refresh = dig(answer.body, "data", "refresh_token");
    if (answer.status !== 200 || typeof access !== "string" || typeof refresh !== "string")
      throw new Error(`The sign-in of ${email} answered ${answer.status}`);
    return { access, refresh };
  }

  /**
   * The routes the web reads the most, each checked against its schema in the contract: an answer with `1` where the
   * contract says `boolean`, or a field that is missing, fails here with the path of the field.
   */
  async checkCore(token: string): Promise<void> {
    await this.checked("/app/capabilities");
    await this.checked("/plans");
    await this.checked("/me/context", { token });
    await this.checked("/me/subscription", { token });
    await this.checked("/me/usage", { token });
  }

  /**
   * Calls the backend and checks the answer against the contract: the status, then every field of the schema of
   * that route. Returns the answer so the test can read it.
   */
  async checked(
    path: string,
    options: CallOptions & { contractPath?: string; status?: number } = {},
  ): Promise<Answer> {
    const answer = await this.call(path, options);
    const status = options.status ?? 200;
    if (answer.status !== status)
      throw new Error(
        `${options.method ?? "GET"} ${path} answered ${answer.status}, the test expected ${status}: ${JSON.stringify(answer.body).slice(0, 300)}`,
      );
    assertMatchesContract(
      loadContract(),
      {
        path: options.contractPath ?? path.split("?")[0] ?? path,
        method: options.method ?? "GET",
        status,
      },
      answer.body,
    );
    return answer;
  }
}
