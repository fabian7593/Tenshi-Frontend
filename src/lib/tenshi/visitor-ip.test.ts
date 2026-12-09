import { describe, expect, it } from "vitest";
import { clientIpFrom } from "../security/client-ip";
import { createTenshiClient } from "./client";
import { visitorIpHeaders } from "./visitor-ip";

const KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("visitorIpHeaders", () => {
  it("with a key sends the trusted pair and never x-forwarded-for", () => {
    expect(visitorIpHeaders("203.0.113.9", KEY)).toEqual({
      "x-client-ip": "203.0.113.9",
      "x-proxy-key": KEY,
    });
  });

  it("without a key (or an empty one) sends x-forwarded-for, and never the key header", () => {
    expect(visitorIpHeaders("203.0.113.9", undefined)).toEqual({
      "x-forwarded-for": "203.0.113.9",
    });
    expect(visitorIpHeaders("2001:db8::1", "")).toEqual({ "x-forwarded-for": "2001:db8::1" });
  });

  it("sends nothing when there is no IP or it does not look like one, even with a key", () => {
    expect(visitorIpHeaders(undefined, KEY)).toEqual({});
    expect(visitorIpHeaders("1.1.1.1, evil", KEY)).toEqual({});
    expect(visitorIpHeaders("not an ip", undefined)).toEqual({});
  });
});

describe("the IP of the visitor, from the proxy in front of the web to the backend", () => {
  const forwarded = (value: string) => ({ get: () => value });

  it("counts the entries from the right according to the hops, and hands that IP to the headers", () => {
    // A client wrote 6.6.6.6; the two trusted proxies appended the real IP and their own address
    const header = forwarded("6.6.6.6, 203.0.113.9, 10.0.0.2");
    expect(clientIpFrom(header, 1)).toBe("10.0.0.2");
    expect(clientIpFrom(header, 2)).toBe("203.0.113.9");
    expect(clientIpFrom(header, 0)).toBeUndefined();
    expect(visitorIpHeaders(clientIpFrom(header, 2), KEY)["x-client-ip"]).toBe("203.0.113.9");
  });
});

describe("the client of the backend and the visitor IP", () => {
  function call(trustedProxyKey: string | undefined, headers?: Record<string, string>) {
    const seen: Headers[] = [];
    const client = createTenshiClient({
      baseUrl: "http://backend.internal:3000",
      apiKey: "key-123",
      timeoutMs: 1000,
      trustedProxyKey,
      fetch: ((_url: URL, init: RequestInit) => {
        seen.push(new Headers(init.headers));
        return Promise.resolve(
          new Response("{}", { headers: { "content-type": "application/json" } }),
        );
      }) as unknown as typeof fetch,
    });
    return client.request({ path: "/a", clientIp: "203.0.113.9", headers }).then(() => seen[0]);
  }

  it("sends x-client-ip and x-proxy-key when the key is set", async () => {
    const headers = await call(KEY);
    expect(headers?.get("x-client-ip")).toBe("203.0.113.9");
    expect(headers?.get("x-proxy-key")).toBe(KEY);
    expect(headers?.has("x-forwarded-for")).toBe(false);
  });

  it("sends x-forwarded-for when there is no key", async () => {
    const headers = await call(undefined);
    expect(headers?.get("x-forwarded-for")).toBe("203.0.113.9");
    expect(headers?.has("x-client-ip")).toBe(false);
    expect(headers?.has("x-proxy-key")).toBe(false);
  });

  it("does not let a caller write the headers of the visitor IP", async () => {
    const headers = await call(KEY, { "x-client-ip": "6.6.6.6", "X-Proxy-Key": "forged" });
    expect(headers?.get("x-client-ip")).toBe("203.0.113.9");
    expect(headers?.get("x-proxy-key")).toBe(KEY);
  });
});
