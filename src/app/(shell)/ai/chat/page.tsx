import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChatPage } from "@/features/ai";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.chat"))("title") };
}

/** The chat of the AI, with a new conversation. */
export default function ChatRoute() {
  return <ChatPage conversationId={null} />;
}
