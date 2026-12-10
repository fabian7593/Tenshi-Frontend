"use client";

import { CheckCircle2, CircleDashed, CircleHelp, TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { CopyButton } from "@/components/ui";
import type { DnsRecord, DomainCheck, RecordCheck } from "../domain-rules";

const CELL = "py-2 pe-3 align-middle max-md:flex max-md:flex-col max-md:p-0";
const CELL_LABEL = "text-xs font-medium text-muted md:hidden";

/** The records to create, with a button that copies each name and each value. On a phone each record is a small card. */
export function DomainRecords({ records }: { records: readonly DnsRecord[] }) {
  const t = useTranslations("branding.domain.records");
  return (
    <table
      className="w-full border-collapse text-start text-sm max-md:block"
      data-testid="domain-records"
    >
      <thead className="text-xs text-muted max-md:sr-only">
        <tr>
          {(["type", "name", "value"] as const).map((column) => (
            <th key={column} scope="col" className="py-2 pe-3 text-start font-medium">
              {t(column)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:flex max-md:flex-col max-md:gap-3">
        {records.map((record) => (
          <tr
            key={`${record.type} ${record.name}`}
            className="border-t border-border max-md:flex max-md:flex-col max-md:gap-2 max-md:rounded-md max-md:border max-md:p-3"
          >
            <th scope="row" className={`${CELL} text-start font-semibold`}>
              <span className={CELL_LABEL}>{t("type")}</span>
              {record.type}
            </th>
            {(["name", "value"] as const).map((column) => (
              <td key={column} className={CELL}>
                <span className={CELL_LABEL}>{t(column)}</span>
                <span className="flex min-w-0 items-center gap-1">
                  <code className="min-w-0 font-mono text-[13px] break-all">{record[column]}</code>
                  <CopyButton
                    value={record[column]}
                    label={t(column === "name" ? "copyName" : "copyValue", { type: record.type })}
                    copiedLabel={t("copied")}
                  />
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const LOOKS = {
  ok: { icon: CheckCircle2, color: "text-success" },
  missing: { icon: CircleDashed, color: "text-muted" },
  different: { icon: TriangleAlert, color: "text-warning" },
  unavailable: { icon: CircleHelp, color: "text-muted" },
} as const;

function Result({ type, check }: { type: DnsRecord["type"]; check: RecordCheck }) {
  const t = useTranslations("branding.domain.check");
  const format = useFormatter();
  const { icon: Icon, color } = LOOKS[check.result];
  const text =
    check.result === "different" && check.found.length > 0
      ? t("different", { found: format.list(check.found) })
      : t(check.result === "different" ? "missing" : check.result);
  return (
    <li className="flex items-start gap-2 text-sm" data-testid={`domain-result-${type}`}>
      <Icon className={`mt-0.5 size-4 shrink-0 ${color}`} aria-hidden="true" />
      <span className="min-w-0 break-words">
        <b className="font-semibold">{type}</b> {text}
      </span>
    </li>
  );
}

/** What the last check found in each record, in words. It is announced when it changes. */
export function DomainResults({ check }: { check: DomainCheck }) {
  return (
    <div role="status">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        <Result type="CNAME" check={check.cname} />
        <Result type="TXT" check={check.txt} />
      </ul>
    </div>
  );
}
