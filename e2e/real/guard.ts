import type { BrowserContext, Response } from "@playwright/test";

/**
 * Watches what the browser receives from the web during a test and reports what must never happen:
 * - an answer of the web with a 5xx status (the web broke; the backend refusing something is a 4xx and is not this);
 * - JSON from the web that does not parse (the routes of the web that answer JSON, such as `/api/health`);
 * - the API key or the address of the backend in anything the browser got (pages, data of the screens, JSON).
 * The web talks to the backend only from its server: none of that may reach the browser.
 */
export class BrowserGuard {
  readonly problems: string[] = [];
  private pending: Promise<void>[] = [];

  constructor(
    private readonly webOrigin: string,
    private readonly secrets: { apiKey: string; apiUrl: string },
  ) {}

  watch(context: BrowserContext): void {
    context.on("response", (response) => {
      this.pending.push(this.inspect(response));
    });
  }

  private async inspect(response: Response): Promise<void> {
    const url = response.url();
    if (!url.startsWith(this.webOrigin)) return;
    const where = `${response.request().method()} ${new URL(url).pathname}`;
    if (response.status() >= 500) this.problems.push(`${where} answered ${response.status()}`);
    const type = response.headers()["content-type"] ?? "";
    const readable = /json|text\/|x-component/.test(type);
    if (!readable || response.status() >= 300) return;
    let body: string;
    try {
      body = await response.text();
    } catch {
      return;
    }
    if (/json/.test(type)) {
      try {
        JSON.parse(body);
      } catch {
        this.problems.push(`${where} answered JSON that does not parse`);
      }
    }
    if (body.includes(this.secrets.apiKey)) this.problems.push(`${where} carries the API key`);
    if (body.includes(this.secrets.apiUrl))
      this.problems.push(`${where} carries the address of the backend`);
  }

  /** Waits for the answers still being read and throws one error with everything found. */
  async assertClean(): Promise<void> {
    await Promise.all(this.pending);
    this.pending = [];
    if (this.problems.length > 0)
      throw new Error(`The browser received what it must not:\n  ${this.problems.join("\n  ")}`);
  }
}
