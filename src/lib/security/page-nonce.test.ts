import { describe, expect, it } from "vitest";
import { pageNonce } from "./page-nonce";

const pageWith = (...nonces: string[]) =>
  ({ scripts: nonces.map((nonce) => ({ nonce })) }) as unknown as Pick<Document, "scripts">;

describe("pageNonce", () => {
  it("takes the nonce of the first script that has one", () => {
    expect(pageNonce(pageWith("", "abc123", "other"))).toBe("abc123");
  });

  it("is undefined when no script has a nonce (a page without the policy)", () => {
    expect(pageNonce(pageWith("", ""))).toBeUndefined();
    expect(pageNonce(pageWith())).toBeUndefined();
  });

  it("is undefined on the server, where there is no document", () => {
    expect(pageNonce()).toBeUndefined();
  });
});
