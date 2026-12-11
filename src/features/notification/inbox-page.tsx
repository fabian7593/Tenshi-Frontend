import { requireContext } from "@/features/auth/server";
import { loadBellAction } from "./bell-actions";
import { InboxList } from "./components/inbox-list";

const SIZES = [10, 25, 50];

const numberOf = (value: string | string[] | undefined, fallback: number): number => {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
};

/** `/account/notifications`: the whole list of the person's notifications, the newest first, paginated. */
export async function NotificationsInboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireContext();
  const query = await searchParams;
  const size = SIZES.includes(numberOf(query.size, 10)) ? numberOf(query.size, 10) : 10;
  const page = numberOf(query.page, 1);
  const state = await loadBellAction(page, size);
  return state.ok ? (
    <InboxList
      items={state.items}
      total={state.total}
      unread={state.unread}
      page={page}
      size={size}
      error={false}
    />
  ) : (
    <InboxList items={[]} total={0} unread={0} page={1} size={size} error />
  );
}
