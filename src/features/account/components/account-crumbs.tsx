"use client";

import { usePathname } from "next/navigation";
import { Breadcrumb, type Crumbs } from "@/components/ui";

/** Breadcrumb of the account pages: Account, then the tab the person is on. */
export function AccountCrumbs({
  label,
  area,
  backLabel,
  tabs,
}: {
  label: string;
  area: string;
  backLabel: string;
  tabs: readonly { href: string; label: string; exact?: boolean }[];
}) {
  const pathname = usePathname();
  const tab = [...tabs]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const crumbs: Crumbs = {
    label,
    items: [
      // On the first tab the area is this same page: a link to where one already is (and "back to" it) goes nowhere
      { label: area, ...(pathname === "/account" ? {} : { href: "/account" }) },
      ...(tab === undefined ? [] : [{ label: tab.label }]),
    ],
    backLabel,
  };
  return <Breadcrumb crumbs={crumbs} />;
}
