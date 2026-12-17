import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChatPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.chat"))("title") };
}

/** The chat of the AI, on one conversation. */
export default async function ChatConversationRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ChatPage conversationId={id} />;
}
