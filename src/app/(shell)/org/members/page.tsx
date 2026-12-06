import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MembersPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.members"))("title") };
}

export default function MembersRoute({
  searchParams,
}: {
  searchParams: Parameters<typeof MembersPage>[0]["searchParams"];
}) {
  return <MembersPage searchParams={searchParams} />;
}
