import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RegisterPage } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.register"))("title") };
}

export default function RegisterRoute() {
  return <RegisterPage />;
}
