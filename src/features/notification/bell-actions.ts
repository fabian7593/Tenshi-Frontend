"use server";

import { revalidatePath } from "next/cache";
import { peekContext, requireContext } from "@/features/auth/server";
import { listMine, markRead, readAll, unreadCount, type BellItem } from "./dal/bell";

export type BellItemView = BellItem;

const ID_PATTERN = /^\d{1,12}$/;

/** What the bell and the inbox page show. `ok: false` is the error state; nothing else is exposed. */
export type BellState =
  { ok: true; unread: number; items: BellItem[]; total: number } | { ok: false };

/** The count of unread notifications (the bell calls it every 60 s while the tab is visible). */
export async function unreadCountAction(): Promise<number | null> {
  const access = await peekContext();
  if (access === null) return null;
  const result = await unreadCount(access.session);
  return result.ok ? result.value : null;
}

/** The count and one page of the notifications of the person who is signed in, the newest first. */
export async function loadBellAction(page = 1, size = 10): Promise<BellState> {
  const access = await requireContext();
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const safeSize = Number.isInteger(size) && size >= 1 && size <= 50 ? size : 10;
  const [list, count] = await Promise.all([
    listMine(access.session, safePage, safeSize),
    unreadCount(access.session),
  ]);
  if (!list.ok || !count.ok) return { ok: false };
  return { ok: true, unread: count.value, items: list.value.items, total: list.value.total };
}

/** Marks one notification as read (the backend answers 404 for someone else's). */
export async function markReadAction(id: string): Promise<boolean> {
  if (!ID_PATTERN.test(id)) return false;
  const access = await requireContext();
  const result = await markRead(access.session, id);
  if (result.ok) revalidatePath("/account/notifications");
  return result.ok;
}

/** Marks every unread notification as read. */
export async function readAllAction(): Promise<boolean> {
  const access = await requireContext();
  const result = await readAll(access.session);
  if (result.ok) revalidatePath("/account/notifications");
  return result.ok;
}
