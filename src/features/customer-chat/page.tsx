import { MessageCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadError,
  PageHeader,
} from "@/components/ui";
import Link from "@/components/ui/link";
import { getConfig } from "@/lib/config/server";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { OrgFrame } from "@/features/organizations";
import { ChatScreen } from "./components/chat-screen";
import { getChat, getConversations } from "./dal/company";
import { CUSTOMER_CHAT_MODULE, CUSTOMER_CHAT_ORG_HREF, CUSTOMER_CHAT_OWN_HREF } from "./rules";

const FIRST_PAGE = 10;

/**
 * P · `/org/customer-chat` (a tab of the company) and `/customer-chat` (the account, in a SaaS without companies): the
 * chat that answers the visitors of the website with the files of the company (spec 130, 5.10). The module off: 404. A
 * plan without it: what it is, and "Change plan" where there are plans.
 */
export async function CustomerChatPage({ where }: { where: "org" | "own" }) {
  const { context } = await requireContext();
  if (!hasModule(context, CUSTOMER_CHAT_MODULE)) notFound();
  if ((where === "org") !== (context.tenancy === "multi")) notFound();
  const href = where === "org" ? CUSTOMER_CHAT_ORG_HREF : CUSTOMER_CHAT_OWN_HREF;
  const access = await openPage(href);
  if (access === null) return <NoAccess />;
  const t = await getTranslations("customerChat");
  const chat = await getChat(access.session);
  if (!chat.ok && chat.error.kind === "http" && chat.error.status === 404) notFound();

  let body: ReactNode;
  if (!chat.ok) body = <LoadError />;
  else if (chat.value.state === "not_in_plan") {
    body = (
      <Card data-testid="chat-plan">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="size-5 shrink-0" aria-hidden="true" />
            {t("plan.title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm text-muted">{t("plan.body")}</p>
          {hasModule(context, "billing") ? (
            <Button asChild variant="primary">
              <Link href="/billing/plans">{t("plan.change")}</Link>
            </Button>
          ) : null}
        </CardContent>
      </Card>
    );
  } else {
    const conversations = await getConversations(access.session, 1, FIRST_PAGE);
    body = (
      <ChatScreen
        initial={chat.value}
        conversations={conversations.ok ? conversations.value : null}
        name={context.organization?.name ?? null}
        webOrigin={getConfig().origin}
      />
    );
  }

  const intro = (
    <div className="flex flex-col gap-1">
      <h2 className="m-0 font-display text-lg font-semibold">{t("title")}</h2>
      <p className="m-0 text-sm text-muted">{t("subtitle")}</p>
    </div>
  );
  if (where === "org")
    return (
      <OrgFrame href={href} context={context}>
        <div className="flex flex-col gap-6">
          {intro}
          {body}
        </div>
      </OrgFrame>
    );
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} crumbs={await pageCrumbs(href)} />
      {body}
    </>
  );
}
