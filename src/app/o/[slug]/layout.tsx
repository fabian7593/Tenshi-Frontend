import type { ReactNode } from "react";
import { PublicFrame } from "@/features/branding";
import { publicBrandOf } from "@/features/branding/server";
import { onlyAtMain } from "@/features/site/server";

/**
 * The sign-in page of a company with its own address (`/o/{slug}/sign-in`): the frame wears its logo, name and color.
 * An unknown, closed or not white-label address gets the normal frame and the normal sign-in, and says nothing about why.
 */
export default async function BrandedLayout({
  children,
  params,
}: Readonly<{ children: ReactNode; params: Promise<{ slug: string }> }>) {
  // The own domain of a company shows only its own brand: the address of any other one is at the main site
  await onlyAtMain();
  const brand = await publicBrandOf((await params).slug);
  return <PublicFrame brand={brand}>{children}</PublicFrame>;
}
