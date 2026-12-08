import type { ReactNode } from "react";
import { PublicFrame } from "@/features/branding";
import { publicBrandOf } from "@/features/branding/server";

/**
 * The sign-in page of a company with its own address (`/o/{slug}/sign-in`): the frame wears its logo, name and color.
 * An unknown, closed or not white-label address gets the normal frame and the normal sign-in, and says nothing about why.
 */
export default async function BrandedLayout({
  children,
  params,
}: Readonly<{ children: ReactNode; params: Promise<{ slug: string }> }>) {
  const brand = await publicBrandOf((await params).slug);
  return <PublicFrame brand={brand}>{children}</PublicFrame>;
}
