"use client";

import { Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Badge,
  DataTable,
  DropdownMenuItem,
  InfoTip,
  toast,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TableState } from "@/lib/table";
import {
  changeRoleAction,
  reactivateMemberAction,
  removeMemberAction,
  suspendMemberAction,
  transferOwnershipAction,
} from "../actions/members";
import { MEMBERS_TABLE, type RoleOption } from "../members-rules";
import type { MemberState } from "../schemas";
import {
  ChangeRoleDialog,
  MemberConfirm,
  TransferDialog,
  type MemberQuestion,
} from "./member-dialogs";
import { useSupportBlock } from "./support-mode";

/** One row of the table as the server worked it out: names, the role the person may see, and what they may do. */
export interface MemberView {
  id: string;
  name: string;
  email: string | null;
  roleCode: string;
  /** `null`: the role is at the person's level or above, so it is not named. */
  roleName: string | null;
  since: string;
  isSelf: boolean;
  suspended: boolean;
  /** Suspended because the plan shrank: it takes no seat and comes back by itself on a bigger plan. */
  pausedByPlan: boolean;
  canManage: boolean;
  canTransfer: boolean;
}

type Open = { kind: "role" | "transfer" | MemberQuestion; row: MemberView } | null;

/** What each question does when it is answered with yes. */
const ACTIONS = {
  remove: removeMemberAction,
  suspend: suspendMemberAction,
  reactivate: reactivateMemberAction,
} as const satisfies Record<MemberQuestion, (id: string) => Promise<MemberState>>;
const QUESTIONS = ["remove", "suspend", "reactivate"] as const;

/**
 * The members of the company: the standard table (cards on a phone) with the role as a chip and a menu per row. The
 * menu holds only what the person may do to that row; the backend checks it again and its answer is shown as text.
 */
export function MembersTable({
  rows,
  total,
  state,
  offered,
  roleFilter,
  companyName,
  savedCards,
  error,
}: {
  rows: readonly MemberView[];
  total: number;
  state: TableState;
  /** The roles the person may give: the select of the dialogs. */
  offered: readonly RoleOption[];
  roleFilter: readonly RoleOption[];
  companyName: string;
  /** Cards can be saved in this project: whoever hands the company over reads what happens to theirs. */
  savedCards: boolean;
  error?: boolean;
}) {
  const t = useTranslations("organizations.members");
  const transfer = useTranslations("organizations.transfer");
  const format = useFormatter();
  const errors = useErrorText();
  const [open, setOpen] = useState<Open>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  // A support visit that only looks, or that may not hand the company over, sees those items turned off
  const manageBlock = useSupportBlock("organization.member_manage");
  const transferBlock = useSupportBlock("organization.transfer");

  const close = () => {
    setOpen(null);
    setFailure(undefined);
  };
  /** Runs one action; on success it closes the window and says so, on failure it keeps it open with the reason. */
  const run = (task: () => Promise<MemberState>, done: string) => {
    startTransition(async () => {
      const result = await task();
      if (result.ok === true) {
        close();
        toast({ title: done, tone: "success" });
      } else {
        // A `402 seats_limit` also opens the plan sheet of the app; the window keeps the reason
        setFailure(errors.text(result.view));
      }
    });
  };

  const columns: DataColumn<MemberView>[] = [
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <div className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{row.name}</span>
            {row.isSelf ? <Badge tone="accent">{t("you")}</Badge> : null}
            {row.pausedByPlan ? (
              <span className="inline-flex items-center gap-1" data-testid="paused-by-plan">
                <Badge tone="neutral">{t("pausedByPlan")}</Badge>
                <InfoTip label={t("pausedByPlanAbout")} help={t("pausedByPlanHelp")} />
              </span>
            ) : row.suspended ? (
              <Badge tone="warning">{t("suspended")}</Badge>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      id: "email",
      header: t("columns.email"),
      sortKey: "email",
      card: "detail",
      cell: (row) => row.email ?? "",
    },
    {
      id: "role",
      header: t("columns.role"),
      card: "detail",
      cell: (row) =>
        row.roleName === null ? (
          <Badge tone="neutral">{t("higherRole")}</Badge>
        ) : (
          <Badge tone="violet">{row.roleName}</Badge>
        ),
    },
    {
      id: "since",
      header: t("columns.since"),
      sortKey: "created_date",
      priority: 2,
      cell: (row) => format.dateTime(new Date(row.since), { dateStyle: "medium" }),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "role_code",
      label: t("columns.role"),
      options: roleFilter.map((role) => ({ value: role.code, label: role.name })),
    },
  ];
  const hasActions = rows.some((row) => row.canManage || row.canTransfer);

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={MEMBERS_TABLE}
        rowId={(row) => row.id}
        rowLabel={(row) => row.name}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        empty={{ icon: Users, title: t("empty.title"), description: t("empty.body") }}
        rowActions={
          hasActions
            ? (row) =>
                row.canManage || row.canTransfer ? (
                  <>
                    {row.canManage ? (
                      <DropdownMenuItem
                        disabled={manageBlock !== null}
                        title={manageBlock ?? undefined}
                        onSelect={() => {
                          setOpen({ kind: "role", row });
                        }}
                      >
                        {t("actions.changeRole")}
                      </DropdownMenuItem>
                    ) : null}
                    {row.canManage ? (
                      <DropdownMenuItem
                        disabled={manageBlock !== null}
                        title={manageBlock ?? undefined}
                        onSelect={() => {
                          setOpen({ kind: row.suspended ? "reactivate" : "suspend", row });
                        }}
                      >
                        {t(row.suspended ? "actions.reactivate" : "actions.suspend")}
                      </DropdownMenuItem>
                    ) : null}
                    {row.canTransfer ? (
                      <DropdownMenuItem
                        disabled={transferBlock !== null}
                        title={transferBlock ?? undefined}
                        onSelect={() => {
                          setOpen({ kind: "transfer", row });
                        }}
                      >
                        {t("actions.transfer")}
                      </DropdownMenuItem>
                    ) : null}
                    {row.canManage ? (
                      <DropdownMenuItem
                        danger
                        disabled={manageBlock !== null}
                        title={manageBlock ?? undefined}
                        onSelect={() => {
                          setOpen({ kind: "remove", row });
                        }}
                      >
                        {t("actions.remove")}
                      </DropdownMenuItem>
                    ) : null}
                  </>
                ) : null
            : undefined
        }
      />
      <ChangeRoleDialog
        open={open?.kind === "role"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        memberName={open?.row.name ?? ""}
        companyName={companyName}
        currentRole={open?.row.roleCode ?? ""}
        roles={offered}
        pending={pending}
        error={failure}
        onSave={(roleCode) => {
          if (open !== null)
            run(
              () => changeRoleAction(open.row.id, roleCode),
              t("changeRole.done", {
                name: open.row.name,
                role: offered.find((role) => role.code === roleCode)?.name ?? "",
                company: companyName,
              }),
            );
        }}
      />
      {QUESTIONS.map((kind) => (
        <MemberConfirm
          key={kind}
          kind={kind}
          open={open?.kind === kind}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          memberName={open?.row.name ?? ""}
          companyName={companyName}
          pausedByPlan={open?.row.pausedByPlan ?? false}
          pending={pending}
          error={failure}
          onConfirm={() => {
            if (open !== null)
              run(
                () => ACTIONS[kind](open.row.id),
                t(`${kind}.done`, { name: open.row.name, company: companyName }),
              );
          }}
        />
      ))}
      <TransferDialog
        open={open?.kind === "transfer"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        memberName={open?.row.name ?? ""}
        companyName={companyName}
        roles={offered}
        savedCards={savedCards}
        pending={pending}
        error={failure}
        onConfirm={(previousRole, typed) => {
          if (open !== null)
            run(
              () => transferOwnershipAction(open.row.id, previousRole, typed),
              transfer("done", { name: open.row.name, company: companyName }),
            );
        }}
      />
    </>
  );
}
