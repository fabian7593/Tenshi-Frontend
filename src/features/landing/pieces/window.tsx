import { Bell } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { DiamondMark } from "@/components/shell/diamond-mark";
import type { SectionContext } from "../sections/context";
import type { LandingTexts } from "../texts";
import { publicConfig } from "../../../../tenshi-web.config";
import { PieceChart } from "./chart";
import { PieceRows } from "./rows";

type Preview = NonNullable<LandingTexts["preview"]>;

/** The mark of the SaaS, small. */
export function BrandMark({ size = 20 }: { size?: number }) {
  if (publicConfig.logo === null) return <DiamondMark size={size} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- it comes from this web, as in `Logo`
    <img src={publicConfig.logo} alt="" width={size} height={size} className="object-contain" />
  );
}

/** A notice of the app, as it arrives. */
export function PieceNotice({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="lp-notice">
      <span className="lp-notice-icon">
        <Bell className="size-4" />
      </span>
      <span className="lp-row-text">
        <b>{title}</b>
        <span>{detail}</span>
      </span>
    </div>
  );
}

/** What needs somebody now goes first: it is what a notice would say. */
export const byUrgency = (preview: Preview): Preview["rows"] => [
  ...preview.rows.filter((row) => row.tone === "active"),
  ...preview.rows.filter((row) => row.tone === "next"),
  ...preview.rows.filter((row) => row.tone === "done"),
];

/** What the example says, for who does not see it. */
export async function pictureText(context: SectionContext, preview: Preview): Promise<string> {
  const t = await getTranslations("landing");
  const rows = new Intl.ListFormat(context.locale, { type: "unit" }).format(
    preview.rows.map((row) => `${row.title} (${row.state})`),
  );
  return t("windowPicture", { name: context.name, title: preview.title, rows });
}

/**
 * A window of the product, drawn with its own pieces and the words of the project: a menu, the week and what is next. It
 * is one picture (`role="img"`), marked as an example.
 */
export async function PieceWindow({
  context,
  preview,
}: {
  context: SectionContext;
  preview: Preview;
}) {
  const t = await getTranslations("landing");
  const [next] = byUrgency(preview);
  const description = await pictureText(context, preview);
  return (
    <div role="img" aria-label={description} className="lp-stage">
      <div className="lp-window" aria-hidden="true">
        <div className="lp-window-bar">
          <BrandMark />
          <span>{context.name}</span>
          <em>{t("example")}</em>
        </div>
        <div className="lp-window-body">
          <div className="lp-window-menu">
            {preview.menu.map((item, index) => (
              <span key={item} data-current={index === 0 ? "true" : undefined}>
                {item}
              </span>
            ))}
          </div>
          <div className="lp-window-main">
            <strong>{preview.title}</strong>
            <div className="lp-window-card">
              <small>{preview.chart}</small>
              <PieceChart locale={context.locale} />
            </div>
            <PieceRows preview={preview} />
          </div>
        </div>
      </div>
      {next === undefined ? null : (
        <div className="lp-float" aria-hidden="true">
          <PieceNotice title={next.title} detail={next.detail} />
        </div>
      )}
    </div>
  );
}
