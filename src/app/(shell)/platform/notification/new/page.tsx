import type { Metadata } from "next";
import { NotificationNewPage, NotificationTabTitle } from "@/features/notification";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await NotificationTabTitle("new") };
}

export default function Route() {
  return <NotificationNewPage />;
}
