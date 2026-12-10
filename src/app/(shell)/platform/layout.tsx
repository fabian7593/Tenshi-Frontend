import type { ReactNode } from "react";
import { onlyAtMain } from "@/features/site/server";

/** The platform is run from the main address only: it does not exist at the own domain of a company. */
export default async function PlatformLayout({ children }: Readonly<{ children: ReactNode }>) {
  await onlyAtMain();
  return children;
}
