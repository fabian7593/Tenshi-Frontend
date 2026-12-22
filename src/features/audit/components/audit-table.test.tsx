// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { parseTableState } from "@/lib/table";
import { renderIntl } from "../../../../test/render";
import { AUDIT_TABLE } from "../schemas";
import { AuditTable } from "./audit-table";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/platform/audit",
}));

const row = {
  id: "1",
  at: "2026-12-21T10:00:00Z",
  action: "user.logged_in",
  actor: { name: "Lucía Mora", email: "lucia@example.com" },
  actorGone: false,
  about: null,
  company: "",
  role: "",
  reason: "",
  ip: "",
  entity: "",
  entityId: "",
  requestId: "",
  changes: "",
};

describe("AuditTable", () => {
  it("an event of one line is still a 24 px target on a phone", () => {
    renderIntl(<AuditTable rows={[row]} total={1} state={parseTableState({}, AUDIT_TABLE)} />, {
      locale: "es",
    });
    for (const opener of screen.getAllByRole("button", { name: /Entró/ })) {
      expect(opener).toHaveClass("min-h-6");
    }
  });
});
