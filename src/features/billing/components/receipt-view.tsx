import { Download } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { formatMoney } from "../money";
import { methodLabel, type Party, type ReceiptView } from "../payment-list-rules";

/** The seller or the buyer of a receipt, as the backend wrote them when it was issued (a snapshot). */
function PartyBlock({ title, party }: { title: string; party: Party }) {
  const t = useTranslations("billing.receipts");
  const lines = [
    party.name,
    party.taxId === null ? null : t("taxId", { id: party.taxId }),
    ...party.address,
    party.email,
  ].filter((line): line is string => line !== null && line !== "");
  return (
    <div className="flex flex-col gap-1">
      <h3 className="m-0 text-[13px] font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {lines.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t("noParty")}</p>
      ) : (
        lines.map((line, index) => (
          <p key={`${String(index)}-${line}`} className="m-0 text-sm">
            {line}
          </p>
        ))
      )}
    </div>
  );
}

/**
 * One receipt in full. Every figure and line is the backend's (it is a snapshot made when the payment succeeded, in the
 * language of that day); the page works nothing out. The PDF goes through the web, so the token stays on the server.
 */
export function ReceiptDetail({ receipt }: { receipt: ReceiptView }) {
  const t = useTranslations("billing.receipts");
  const format = useFormatter();
  const locale = useLocale();
  const money = (minor: number) => formatMoney(minor, receipt.currency, locale);
  const method = methodLabel(receipt.method);
  return (
    <Card data-testid="receipt-detail">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>{t("number", { number: receipt.number })}</CardTitle>
        <Button asChild variant="secondary" size="sm">
          <a
            href={`/billing/receipts/${String(receipt.id)}/pdf`}
            download
            data-testid="receipt-pdf"
          >
            <Download aria-hidden="true" />
            {t("download")}
          </a>
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <p className="m-0 text-sm text-muted">
          {t("issued", {
            date: format.dateTime(new Date(receipt.issuedAt), { dateStyle: "long" }),
          })}
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          <PartyBlock title={t("seller")} party={receipt.seller} />
          <PartyBlock title={t("buyer")} party={receipt.buyer} />
        </div>
        <table className="w-full border-collapse text-sm" data-testid="receipt-lines">
          <caption className="sr-only">{t("lines")}</caption>
          <thead>
            <tr className="border-b border-border text-start text-[13px] text-muted">
              <th scope="col" className="py-2 text-start font-medium">
                {t("description")}
              </th>
              <th scope="col" className="py-2 text-end font-medium">
                {t("amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {receipt.lines.map((line, index) => (
              <tr key={`${String(index)}-${line.description}`} className="border-b border-border">
                <td className="py-2">
                  {line.quantity > 1
                    ? `${line.description} × ${String(line.quantity)}`
                    : line.description}
                </td>
                <td className="py-2 text-end">{money(line.amount)}</td>
              </tr>
            ))}
            {receipt.discount > 0 ? (
              <tr className="border-b border-border">
                <td className="py-2">{t("discount")}</td>
                <td className="py-2 text-end">{`− ${money(receipt.discount)}`}</td>
              </tr>
            ) : null}
            {receipt.creditApplied > 0 ? (
              <tr className="border-b border-border">
                <td className="py-2">{t("credit")}</td>
                <td className="py-2 text-end">{`− ${money(receipt.creditApplied)}`}</td>
              </tr>
            ) : null}
            <tr>
              <th scope="row" className="py-2 text-start font-bold">
                {t("total")}
              </th>
              <td className="py-2 text-end font-bold" data-testid="receipt-total">
                {money(receipt.total)}
              </td>
            </tr>
          </tbody>
        </table>
        <div className="flex flex-col gap-1 text-sm">
          <p className="m-0 text-muted">
            {t("paymentRef", { reference: receipt.paymentReference })}
          </p>
          {method === null ? null : (
            <p className="m-0 text-muted" data-testid="receipt-method">
              {method.last4 === null
                ? t("methodWallet", { brand: method.brand })
                : t("methodCard", { brand: method.brand, last4: method.last4 })}
            </p>
          )}
          {receipt.refunds.map((refund, index) => (
            <p
              key={`${String(index)}-${refund.date}`}
              className="m-0 text-muted"
              data-testid="receipt-refund"
            >
              {t("refundLine", {
                amount: money(refund.amount),
                date: format.dateTime(new Date(refund.date), { dateStyle: "medium" }),
              })}
            </p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
