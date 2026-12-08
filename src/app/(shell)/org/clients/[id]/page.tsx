import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientDetailPage } from "@/features/agency";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("agency.detail"))("title") };
}

export default function ClientDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  return <ClientDetailPage params={params} />;
}
