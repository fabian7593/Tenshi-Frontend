import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import type { AdminPaymentRow } from "../payments-admin-rules";

type Payer = Pick<AdminPaymentRow, "userId" | "company" | "payer">;

/** The company a payment was made for, which opens it in the console. `null`: the payment is of a person (single mode). */
export function PaidFor({ payment }: { payment: Payer }) {
  if (payment.company === null) return null;
  return (
    <Link
      href={`/platform/organizations/${encodeURIComponent(payment.company.id)}`}
      className="font-medium break-words underline-offset-4 hover:underline"
    >
      {payment.company.name}
    </Link>
  );
}

/** The person who paid: the name (or the email, for an account with no name) and the email. An account that is gone says so. */
export function PaidBy({ payment }: { payment: Payer }) {
  const t = useTranslations("billing.platformPayments");
  if (payment.userId === null) return null;
  const name = payment.payer?.name.trim() ?? "";
  const email = payment.payer?.email ?? "";
  if (name === "" && email === "") return <span className="text-muted">{t("payerGone")}</span>;
  return (
    <span className="block min-w-0">
      <Link
        href={`/platform/users/${encodeURIComponent(payment.userId)}`}
        className="break-words underline-offset-4 hover:underline"
      >
        {name === "" ? email : name}
      </Link>
      {name === "" || email === "" ? null : (
        <span className="block truncate text-xs text-muted">{email}</span>
      )}
    </span>
  );
}
