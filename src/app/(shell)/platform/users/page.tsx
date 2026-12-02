import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UsersPage } from "@/features/users";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("users"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <UsersPage searchParams={searchParams} />;
}
