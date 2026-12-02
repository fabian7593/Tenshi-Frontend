import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordRoute } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.forgot"))("title") };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordRoute />;
}
