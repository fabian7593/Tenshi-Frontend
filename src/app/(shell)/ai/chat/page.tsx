import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChatPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.chat"))("title") };
}

/** The chat of the AI, with a new conversation; `?task=<id>` opens the window of a task (5c). */
export default async function ChatRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { task } = await searchParams;
  return <ChatPage conversationId={null} taskId={typeof task === "string" ? task : null} />;
}
