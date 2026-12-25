import { getTranslations } from "next-intl/server";
import type { SectionContext } from "../sections/context";
import { ACCESS_LEVELS, type LandingTexts } from "../texts";

type Access = NonNullable<LandingTexts["access"]>;

/**
 * Who may do what, as a board: the roles down, the parts of the product across. One look means one thing, the same in the
 * cells and in the legend. It is one picture (`role="img"`), marked as an example.
 */
export async function PieceAccess({
  context,
  access,
}: {
  context: SectionContext;
  access: Access;
}) {
  const t = await getTranslations("landing");
  const list = (items: string[], type: "unit" | "conjunction" = "unit") =>
    new Intl.ListFormat(context.locale, { type }).format(items);
  const rows = access.roles
    .map(
      (role) =>
        `${role.name}: ${list(access.areas.map((area, index) => `${area}, ${t(`levels.${role.levels[index] ?? "none"}`)}`))}`,
    )
    .join(". ");
  return (
    <div
      role="img"
      aria-label={t("accessPicture", { name: context.name, rows })}
      className="lp-board"
    >
      <div aria-hidden="true">
        <div
          className="lp-board-grid"
          style={{ "--lp-areas": access.areas.length } as React.CSSProperties}
        >
          <span className="lp-board-title">{access.title}</span>
          {access.areas.map((area) => (
            <span key={area} className="lp-board-area">
              {area}
            </span>
          ))}
          {access.roles.map((role, row) => (
            <div key={role.name} className="lp-board-row">
              <b>{role.name}</b>
              {role.levels.map((level, column) => (
                <span key={access.areas[column]} className="lp-board-cell">
                  <i
                    data-level={level}
                    style={{ animationDelay: `${250 + row * 90 + column * 70}ms` }}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
        <p className="lp-board-legend">
          {ACCESS_LEVELS.map((level) => (
            <span key={level}>
              <i data-level={level} />
              {t(`levels.${level}`)}
            </span>
          ))}
          <em>{t("example")}</em>
        </p>
      </div>
    </div>
  );
}
