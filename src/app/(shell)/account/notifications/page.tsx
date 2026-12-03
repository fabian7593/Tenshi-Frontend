import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NotificationsInboxPage } from "@/features/notification";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("notification.bell"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <NotificationsInboxPage searchParams={searchParams} />;
}
