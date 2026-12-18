import { MessageSquareOff } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { Button, EmptyState } from "@/components/ui";

/**
 * The link of a conversation this person may not open: it is not shared with them any more, it was deleted, or it is of
 * another company. It says all of them and never which one, so nobody learns from a link that a conversation exists.
 */
export function CannotOpen() {
  const t = useTranslations("ai.share.closed");
  return (
    <div data-testid="chat-cannot-open">
      <EmptyState
        icon={MessageSquareOff}
        title={t("title")}
        description={t("body")}
        action={
          <Button asChild variant="primary">
            <Link href="/ai/chat">{t("back")}</Link>
          </Button>
        }
      />
    </div>
  );
}
