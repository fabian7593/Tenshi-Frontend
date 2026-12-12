"use client";

import { LogOut, LogOutIcon, UserRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Avatar,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from "@/components/ui";
import { RoleLine } from "./role-note";
import type { ShellActions, ShellUser } from "./types";

/** Menu of the person: account, sign out, and sign out everywhere (which asks first). */
export function UserMenu({
  user,
  actions,
}: {
  user: ShellUser;
  actions: Pick<ShellActions, "signOut" | "signOutEverywhere">;
}) {
  const t = useTranslations("shell");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            label={t("userMenu", { name: user.name })}
            tooltip={false}
            className="rounded-full"
          >
            <Avatar name={user.name} />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5 normal-case tracking-normal">
            <span className="text-sm font-semibold text-text">{user.name}</span>
            <span className="break-all text-[13px] font-normal text-muted">{user.email}</span>
            {user.role == null ? null : <RoleLine role={user.role} />}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/account" className="text-text no-underline hover:text-text">
              <UserRound aria-hidden="true" />
              {t("account")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              startTransition(() => actions.signOut());
            }}
          >
            <LogOut aria-hidden="true" />
            {t("signOut")}
          </DropdownMenuItem>
          <DropdownMenuItem
            danger
            onSelect={() => {
              setConfirming(true);
            }}
          >
            <LogOutIcon aria-hidden="true" />
            {t("signOutEverywhere")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("signOutEverywhereTitle")}
        description={t("signOutEverywhereBody")}
        confirmLabel={t("signOutEverywhere")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          startTransition(() => actions.signOutEverywhere());
        }}
      />
    </>
  );
}
