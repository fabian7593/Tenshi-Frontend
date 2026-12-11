import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RegisterPage } from "@/features/auth";
import { publicPage } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.register");
  return publicPage(t("title"), t("subtitle"));
}

export default async function RegisterRoute({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; plan?: string; price?: string; seats?: string }>;
}) {
  const { oauth, plan, price, seats } = await searchParams;
  return <RegisterPage oauth={oauth} plan={plan} price={price} seats={seats} />;
}
