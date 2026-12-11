import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ listPlans: vi.fn(), loadPublicPlans: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("./dal/plans", () => mocks);

import { loadPlanChoices } from "./plan-choices";
import type { SessionContext } from "@/lib/session/context";

const session = { at: "token" } as never;
const withPermissions = (...names: string[]) =>
  ({ permissions: new Set(names) }) as unknown as SessionContext;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the plans a platform person picks in the dialogs", () => {
  it("asks the backend for the plans on sale only, so many archived ones never hide a new one", async () => {
    mocks.listPlans.mockResolvedValue({
      ok: true,
      value: {
        rows: [
          { code: "new", name: "New", status: "active" },
          { code: "old", name: "Old", status: "archived" },
        ],
        total: 2,
      },
    });
    const choices = await loadPlanChoices(session, withPermissions("plan.get_all"));
    expect(mocks.listPlans).toHaveBeenCalledWith(session, { size: 100, status: "active" });
    // An older backend that ignores the filter still never offers an archived plan
    expect(choices).toEqual([{ code: "new", name: "New" }]);
  });

  it("offers the public plans to whoever cannot read every plan", async () => {
    mocks.loadPublicPlans.mockResolvedValue({
      ok: true,
      value: { plans: [{ code: "pro", name: "Pro" }] },
    });
    expect(await loadPlanChoices(session, withPermissions())).toEqual([
      { code: "pro", name: "Pro" },
    ]);
    expect(mocks.listPlans).not.toHaveBeenCalled();
  });
});
