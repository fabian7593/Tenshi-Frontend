import { useTranslations } from "next-intl";
import { InfoTip } from "@/components/ui";

/**
 * "Who do I invite where?" for an agency, in one small line with an (i): the team goes to the agency, the people of a
 * client go inside the client's own space. It opens on hover, focus and tap, so it does not fill the screen.
 */
export function InviteHelp() {
  const t = useTranslations("agency.inviteHelp");
  return (
    <p className="m-0 flex items-center gap-1.5 text-[13px] text-muted" data-testid="invite-help">
      <span>{t("label")}</span>
      <InfoTip
        label={t("tipLabel")}
        help={
          <span className="flex flex-col gap-1.5">
            <span>{t("team")}</span>
            <span>{t("clients")}</span>
          </span>
        }
      />
    </p>
  );
}
