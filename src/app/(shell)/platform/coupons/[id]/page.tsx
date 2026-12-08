import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CouponEditorPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.platformCoupons"))("title") };
}

export default async function Route({ params }: { params: Promise<{ id: string }> }) {
  return <CouponEditorPage id={(await params).id} />;
}
