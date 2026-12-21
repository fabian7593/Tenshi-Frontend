import { describe, expect, it } from "vitest";
import {
  canCancel,
  canRetry,
  filterOf,
  isActive,
  kindOf,
  pageOf,
  stateOf,
  knownType,
  typeTitle,
} from "./rules";

describe("the tasks in words", () => {
  it("reads the filter and the page of the address", () => {
    expect(filterOf("failed")).toBe("failed");
    expect(filterOf(["done", "x"])).toBe("done");
    expect(filterOf("nope")).toBe("all");
    expect(filterOf(undefined)).toBe("all");
    expect(pageOf("3")).toBe(3);
    expect(pageOf("0")).toBe(1);
    expect(pageOf("1.5")).toBe(1);
    expect(pageOf(undefined)).toBe(1);
  });

  it("reads an unknown state as waiting and an unknown kind as a task", () => {
    expect(stateOf("done")).toBe("done");
    expect(stateOf("weird")).toBe("waiting");
    expect(stateOf(null)).toBe("waiting");
    expect(kindOf("import")).toBe("import");
    expect(kindOf("something")).toBe("task");
  });

  it("asks again while something waits or works", () => {
    expect(isActive(["done", "working"])).toBe(true);
    expect(isActive(["done", "failed", "canceled"])).toBe(false);
  });

  it("retries what failed and cancels only what has not run", () => {
    expect(canRetry("dead")).toBe(true);
    expect(canRetry("failed")).toBe(true);
    expect(canRetry("succeeded")).toBe(false);
    expect(canCancel("pending")).toBe(true);
    expect(canCancel("running")).toBe(false);
    expect(canCancel("dead")).toBe(false);
  });

  it("names a job of the system by its type, in words", () => {
    expect(knownType("webhook.deliver")).toBe("webhook_deliver");
    expect(knownType("event:credits.period_grant")).toBe("event_credits_period_grant");
    expect(knownType("orders.export")).toBeNull();
    expect(typeTitle("webhook.deliver")).toBe("Webhook deliver");
    expect(typeTitle("email_send")).toBe("Email send");
    expect(typeTitle("")).toBe("");
  });
});
