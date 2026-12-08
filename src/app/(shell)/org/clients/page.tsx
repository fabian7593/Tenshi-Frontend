import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientsPage } from "@/features/agency";
import type { SearchParams } from "@/lib/table";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("agency.clients"))("title") };
}

export default function ClientsRoute({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <ClientsPage searchParams={searchParams} />;
}
