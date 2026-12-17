"use client";

import { LayoutDashboard, Plus } from "lucide-react";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Badge, Button, Card, CardContent, EmptyState } from "@/components/ui";
import { dashboardsByOrigin, type DashboardList, type DashboardRow } from "../rules";
import { BLANK_BOARD, BoardDialog } from "./board-dialog";

/** P21, the dashboards: a group for whose they are and a card for each one, which opens it. */
export function BoardList({ list }: { list: DashboardList }) {
  const t = useTranslations("reports.boards");
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const own = list.dashboards.some((board) => board.canEdit);
  const add = (
    <Button
      variant="primary"
      onClick={() => {
        setAdding(true);
      }}
      data-testid="board-new"
    >
      <Plus aria-hidden />
      {t("new")}
    </Button>
  );
  return (
    <div className="flex flex-col gap-6" data-testid="board-list">
      {own ? (
        <div className="flex justify-end">{add}</div>
      ) : (
        <EmptyState
          icon={LayoutDashboard}
          title={t("empty.title")}
          description={t("empty.description")}
          action={add}
          className="py-8"
        />
      )}
      {dashboardsByOrigin(list.dashboards).map((group) => (
        <section
          key={group.origin}
          className="flex flex-col gap-3"
          aria-labelledby={`boards-${group.origin}`}
          data-testid={`board-group-${group.origin}`}
        >
          <h2 id={`boards-${group.origin}`} className="m-0 text-base font-semibold">
            {t(`group.${group.origin}`)}
          </h2>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {group.rows.map((board) => (
              <li key={board.id} className="flex">
                <BoardCard
                  board={board}
                  canManage={list.canManage}
                  roleName={(code) => list.roles.find((role) => role.code === code)?.name ?? code}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {adding ? (
        <BoardDialog
          id={null}
          initial={BLANK_BOARD}
          writer={list}
          onClose={() => {
            setAdding(false);
          }}
          onSaved={(id) => {
            router.push(`/reports/${encodeURIComponent(id)}`);
          }}
        />
      ) : null}
    </div>
  );
}

function BoardCard({
  board,
  canManage,
  roleName,
}: {
  board: DashboardRow;
  /** Who sees one of the company is said only to who decides it. */
  canManage: boolean;
  roleName: (code: string) => string;
}) {
  const t = useTranslations("reports.boards");
  return (
    <Card
      className="relative flex w-full flex-col transition-colors duration-[var(--duration)] focus-within:border-accent hover:border-accent"
      data-testid={`board-${board.id}`}
    >
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <h3 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">
            {/* The whole card opens it; the link is its title */}
            <Link
              href={`/reports/${encodeURIComponent(board.id)}`}
              className="text-text no-underline outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-accent"
            >
              {board.title}
            </Link>
          </h3>
          {board.description === "" ? null : (
            <p className="m-0 text-sm text-muted [overflow-wrap:anywhere]">{board.description}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>{t("charts", { count: board.charts })}</Badge>
          {board.origin === "company" && canManage ? (
            <Badge>
              {board.roles === null
                ? t("seenByAll")
                : t("seenBy", { roles: board.roles.map(roleName).join(", ") })}
            </Badge>
          ) : null}
          {board.sharedWithClients ? <Badge>{t("seenByClients")}</Badge> : null}
        </div>
      </CardContent>
    </Card>
  );
}
