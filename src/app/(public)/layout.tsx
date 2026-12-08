import type { ReactNode } from "react";
import { PublicFrame } from "@/features/branding";

/** Auth pages: the brand panel at the left and the form card at the right (it stacks on narrow screens). */
export default function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PublicFrame brand={null}>{children}</PublicFrame>;
}
