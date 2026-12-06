import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InvitationsPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.invitations"))("title") };
}

export default function InvitationsRoute() {
  return <InvitationsPage />;
}
