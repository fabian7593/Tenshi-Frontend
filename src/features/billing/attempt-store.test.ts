// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const refusal = vi.hoisted(() => ({ listener: null as ((body: string) => void) | null }));

vi.mock("@/lib/drawn-for/browser", () => ({
  onRefusedRequest: (listener: (body: string) => void) => {
    refusal.listener = listener;
    return () => {
      refusal.listener = null;
    };
  },
}));

import { attemptSnapshot, forgetIfRefused, writeAttempt } from "./attempt-store";
import type { Attempt } from "./attempt-rules";

const SLOT = "tenshi.attempt:test";
const attempt = (key: string): Attempt => ({
  key,
  data: { provider: "fake", flow: "direct", token: "fake_tok_success", coupon: null },
});

beforeEach(() => {
  window.sessionStorage.clear();
  refusal.listener = null;
});

describe("an attempt whose call the web refused at the door", () => {
  it("is forgotten, so the next try gets a new key", () => {
    writeAttempt(SLOT, attempt("key-1"));
    const stop = forgetIfRefused(SLOT, "key-1");
    refusal.listener?.('[{"kind":"buy","key":"key-1"}]');
    expect(attemptSnapshot(SLOT)).toBeNull();
    stop();
    expect(refusal.listener).toBeNull();
  });

  it("stays when the refused call was another one", () => {
    writeAttempt(SLOT, attempt("key-1"));
    forgetIfRefused(SLOT, "key-1");
    refusal.listener?.('[{"kind":"buy","key":"key-2"}]');
    expect(attemptSnapshot(SLOT)).not.toBeNull();
  });
});
