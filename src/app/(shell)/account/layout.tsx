import type { ReactNode } from "react";
import { AccountLayout } from "@/features/account";

export default function AccountRoute({ children }: Readonly<{ children: ReactNode }>) {
  return <AccountLayout>{children}</AccountLayout>;
}
