import type { Metadata } from "next";
import { NotificationEditPage, NotificationTabTitle } from "@/features/notification";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: await NotificationTabTitle("edit", (await params).id) };
}

export default async function Route({ params }: Params) {
  return <NotificationEditPage id={(await params).id} />;
}
