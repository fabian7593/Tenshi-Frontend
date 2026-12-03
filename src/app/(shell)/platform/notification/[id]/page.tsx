import type { Metadata } from "next";
import { NotificationDetailPage, NotificationTabTitle } from "@/features/notification";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: await NotificationTabTitle("detail", (await params).id) };
}

export default async function Route({ params }: Params) {
  return <NotificationDetailPage id={(await params).id} />;
}
