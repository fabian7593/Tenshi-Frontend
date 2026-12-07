import type { Metadata } from "next";
import { legalTitle, LegalPage } from "@/features/legal/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await legalTitle("privacy") };
}

export default function PrivacyRoute() {
  return <LegalPage kind="privacy" />;
}
