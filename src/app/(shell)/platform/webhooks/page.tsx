import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WebhooksPage } from "@/features/webhooks/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("webhooks"))("nav") };
}

/** Webhooks (spec 130, phase 4): the destinations of this place. */
export default function PlatformWebhooksRoute() {
  return <WebhooksPage place="platform" />;
}
