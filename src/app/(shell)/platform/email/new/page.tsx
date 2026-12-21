import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewAnnouncementPage } from "@/features/email";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("email.composer"))("title") };
}

export default function Route() {
  return <NewAnnouncementPage />;
}
