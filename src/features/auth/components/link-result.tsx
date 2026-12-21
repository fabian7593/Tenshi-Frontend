import { CheckCircle2, LinkIcon } from "lucide-react";
import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { Button, EmptyState } from "@/components/ui";
import { intentQuery, type PlanIntent } from "@/lib/session/plan-intent";
import { ConfirmAgain } from "./confirm-again";

const EXPIRED_TARGET = {
  // The link works once: whoever opens it again already has the account and only has to sign in
  confirm: "/sign-in",
  reset: "/forgot-password",
  email: "/account",
  subscription: "/sign-in",
} as const;

/** Result of opening the link of an email: confirmed, or a link that expired or was already used. */
export async function LinkResult({
  kind,
  ok,
  intent = null,
}: {
  kind: "confirm" | "reset" | "email" | "subscription";
  ok: boolean;
  /** The plan chosen on the price page: the way to sign in carries it along. */
  intent?: PlanIntent | null;
}) {
  const t = await getTranslations("auth");
  if (ok) {
    return (
      <div className="mx-auto w-full max-w-[400px]">
        <EmptyState
          heading="h1"
          icon={CheckCircle2}
          title={t(kind === "email" ? "confirmEmail.successTitle" : "confirm.successTitle")}
          description={t(kind === "email" ? "confirmEmail.successBody" : "confirm.successBody")}
          action={
            <Button asChild variant="primary">
              <Link href={`/sign-in${intentQuery(intent)}`}>{t("register.toSignIn")}</Link>
            </Button>
          }
        />
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col gap-6">
      <EmptyState
        heading="h1"
        icon={LinkIcon}
        title={t(`${kind === "email" ? "confirmEmail" : kind}.expiredTitle`)}
        description={t(`${kind === "email" ? "confirmEmail" : kind}.expiredBody`)}
        action={
          <Button asChild variant="primary">
            <Link href={EXPIRED_TARGET[kind]}>
              {t(`${kind === "email" ? "confirmEmail" : kind}.expiredAction`)}
            </Link>
          </Button>
        }
      />
      {kind === "confirm" ? <ConfirmAgain /> : null}
    </div>
  );
}
