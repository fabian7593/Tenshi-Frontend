// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { parseTableState } from "@/lib/table";
import { MEMBERS_TABLE } from "../members-rules";
import { MembersTable, type MemberView } from "./members-table";

const reactivate = vi.hoisted(() => vi.fn());
const suspend = vi.hoisted(() => vi.fn());
vi.mock("../actions/members", () => ({
  changeRoleAction: vi.fn(),
  removeMemberAction: vi.fn(),
  transferOwnershipAction: vi.fn(),
  reactivateMemberAction: reactivate,
  suspendMemberAction: suspend,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/org/members",
}));

const row = (patch: Partial<MemberView>): MemberView => ({
  id: "1",
  name: "Olga Owner",
  email: "olga@example.com",
  roleCode: "owner",
  roleName: "Owner",
  since: "2026-01-10T00:00:00Z",
  isSelf: true,
  suspended: false,
  pausedByPlan: false,
  canManage: false,
  canTransfer: false,
  ...patch,
});

const show = (savedCards = true) =>
  renderIntl(
    <MembersTable
      rows={[
        row({}),
        row({
          id: "2",
          name: "Mia Member",
          email: "mia@example.com",
          roleCode: "member",
          roleName: "Member",
          isSelf: false,
          suspended: true,
          pausedByPlan: true,
          canManage: true,
        }),
        row({
          id: "3",
          name: "Sam Stopped",
          isSelf: false,
          suspended: true,
          canManage: true,
        }),
        row({ id: "4", name: "Ada Active", isSelf: false, canManage: true, canTransfer: true }),
      ]}
      total={4}
      state={parseTableState({}, MEMBERS_TABLE)}
      offered={[{ code: "member", name: "Member", level: 10, assignable: true }]}
      roleFilter={[]}
      companyName="Acme Inc."
      savedCards={savedCards}
    />,
  );

describe("a member paused by the plan", () => {
  it("says so with its reason, apart from a member someone suspended", async () => {
    const { user } = show();
    const table = screen.getByRole("table");
    const [, , mia, sam] = within(table).getAllByRole("row");
    expect(within(mia as HTMLElement).getByTestId("paused-by-plan")).toHaveTextContent(
      "Paused by the plan",
    );
    expect(within(sam as HTMLElement).queryByTestId("paused-by-plan")).toBeNull();
    expect(sam).toHaveTextContent("Suspended");
    await user.click(
      within(mia as HTMLElement).getByRole("button", { name: "About paused by the plan" }),
    );
    expect(screen.getByRole("note")).toHaveTextContent("They come back by themselves");
  });

  it("reactivates only with a free seat, and keeps the reason without one", async () => {
    reactivate.mockResolvedValueOnce({
      ok: false,
      view: { kind: "refused", reason: "seats_limit", facts: { limit: 2, used: 2 } },
    });
    reactivate.mockResolvedValueOnce({ ok: true });
    const { user } = show();
    await user.click(
      screen.getAllByRole("button", { name: "Actions for Mia Member" })[0] as HTMLElement,
    );
    await user.click(screen.getByRole("menuitem", { name: "Reactivate" }));
    const dialog = screen.getByRole("dialog", { name: "Reactivate Mia Member in Acme Inc.?" });
    expect(dialog).toHaveTextContent("They were paused when the plan got smaller.");
    await user.click(within(dialog).getByRole("button", { name: "Reactivate" }));
    expect(reactivate).toHaveBeenCalledWith("2");
    // The plan sheet of the app offers "Change plan" (it reads the 402 itself); the window keeps the reason
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Your plan has no free seats (2 of 2 in use).",
    );
    expect(within(dialog).queryByRole("link")).toBeNull();
    const confirm = within(dialog).getByRole("button", { name: "Reactivate" });
    await vi.waitFor(() => {
      expect(confirm).toBeEnabled();
    });
    await user.click(confirm);
    expect(reactivate).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("asks the plain question for a member someone suspended", async () => {
    const { user } = show();
    await user.click(
      screen.getAllByRole("button", { name: "Actions for Sam Stopped" })[0] as HTMLElement,
    );
    await user.click(screen.getByRole("menuitem", { name: "Reactivate" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "They can enter the company again and take a seat of the plan.",
    );
  });
});

describe("suspending a member", () => {
  it("is offered to who works in the company, names the person and the company, and says it is done", async () => {
    suspend.mockResolvedValueOnce({ ok: true });
    const { user } = show();
    await user.click(
      screen.getAllByRole("button", { name: "Actions for Ada Active" })[0] as HTMLElement,
    );
    expect(screen.queryByRole("menuitem", { name: "Reactivate" })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "Suspend" }));
    const dialog = screen.getByRole("dialog", { name: "Suspend Ada Active in Acme Inc.?" });
    expect(dialog).toHaveTextContent("Their role and their work stay");
    await user.click(within(dialog).getByRole("button", { name: "Suspend" }));
    expect(suspend).toHaveBeenCalledWith("4");
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});

describe("handing the company over", () => {
  const openHandOver = async (savedCards: boolean) => {
    const { user } = show(savedCards);
    await user.click(
      screen.getAllByRole("button", { name: "Actions for Ada Active" })[0] as HTMLElement,
    );
    await user.click(screen.getByRole("menuitem", { name: "Hand over the company" }));
    return screen.getByRole("dialog", { name: /Ada Active/ });
  };

  it("says that the saved card of whoever leaves is taken out, and who pays from then on", async () => {
    const dialog = await openHandOver(true);
    expect(dialog).toHaveTextContent(
      "If you saved a card in this company, it is taken out and never charged again.",
    );
    expect(dialog).toHaveTextContent("from then on Ada Active pays it.");
  });

  it("says nothing about cards in a project that keeps none", async () => {
    expect(await openHandOver(false)).not.toHaveTextContent(/card/i);
  });
});
