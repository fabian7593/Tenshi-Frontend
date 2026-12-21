import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { VisitorChatPage } from "@/features/customer-chat/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("customerChat.visitor"))("pageTitle") };
}

/** The chat of a company for its visitors, outside the signed-in app (spec 130, 5.10). */
export default async function VisitorChatRoute({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ key }, search] = await Promise.all([params, searchParams]);
  return <VisitorChatPage chatKey={key} search={search} />;
}
