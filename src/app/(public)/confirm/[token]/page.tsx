import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ConfirmPage } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.confirm"))("title") };
}

/** The link of the registration email: the web calls the backend on its server and shows the result. */
export default async function ConfirmRoute({ params }: { params: Promise<{ token: string }> }) {
  return <ConfirmPage token={(await params).token} />;
}
