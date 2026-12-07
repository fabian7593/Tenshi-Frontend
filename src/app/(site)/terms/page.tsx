import type { Metadata } from "next";
import { legalTitle, LegalPage } from "@/features/legal/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await legalTitle("terms") };
}

export default function TermsRoute() {
  return <LegalPage kind="terms" />;
}
