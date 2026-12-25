import type { Metadata } from "next";
import { ListPage, listTabTitle } from "@/features/lists";

interface RouteProps {
  params: Promise<{ type: string }>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  return { title: await listTabTitle((await params).type) };
}

export default async function Route({ params }: RouteProps) {
  return <ListPage type={(await params).type} />;
}
