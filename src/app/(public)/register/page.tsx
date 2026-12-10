import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RegisterPage } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.register"))("title") };
}

export default async function RegisterRoute({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; plan?: string; price?: string; seats?: string }>;
}) {
  const { oauth, plan, price, seats } = await searchParams;
  return <RegisterPage oauth={oauth} plan={plan} price={price} seats={seats} />;
}
