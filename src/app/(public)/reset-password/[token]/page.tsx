import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ResetPasswordPage } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.reset"))("title") };
}

/** The link of the recovery email: the form appears only while the link is still good. */
export default async function ResetRoute({ params }: { params: Promise<{ token: string }> }) {
  return <ResetPasswordPage token={(await params).token} />;
}
