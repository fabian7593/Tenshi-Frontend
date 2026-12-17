import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { getMyCredits, hasWallet } from "@/features/credits/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { CONVERSATION_ID } from "./chat-rules";
import { ChatScreen } from "./components/chat-screen";
import { getAiFeatures, getAiTiers } from "./dal/ai";
import {
  getConversation,
  getFeedbackOptions,
  listAttachments,
  listConversations,
} from "./dal/chat";
import { getConversationContext } from "./dal/context";
import { getKnowledge } from "./dal/knowledge";
import { getTasks } from "./dal/tasks";
import { addsSources } from "./sources-rights";
import { taskWriterOf } from "./tasks-writer";

const HREF = "/ai/chat";
const SOURCES_HREF = "/ai/sources";
/** The levels of AI in the order the chat offers them: the standard one first. */
const TIER_ORDER = ["standard", "advanced"];

/**
 * `/ai/chat` and `/ai/chat/<id>`: the chat of the AI (P3). It exists only with the module `ai` and the chat on (404
 * otherwise); the menu shows it to who may ask the AI. The backend decides again whose each conversation is.
 */
export async function ChatPage({
  conversationId,
  taskId = null,
}: {
  conversationId: string | null;
  /** 5c: the task the chat opens with (its window; nothing runs from a link). */
  taskId?: string | null;
}) {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  if (conversationId !== null && !CONVERSATION_ID.test(conversationId)) notFound();
  const session = access.session;
  const features = await getAiFeatures(session);
  if (!features.ok) return <LoadError />;
  if (features.value.pieces.chat !== "on") notFound();
  const voting = features.value.pieces.feedback === "on";
  // Step 4: the sources are the module rag; the attachments are a piece of the AI that lives in the sources
  const rag = hasModule(context, "rag");
  const attaching = rag && features.value.pieces.attachments === "on";
  const [t, rows, conversation, tiers, options, wallet, attached, knowledge, tasks] =
    await Promise.all([
      getTranslations("ai.chat"),
      listConversations(session),
      conversationId === null ? Promise.resolve(null) : getConversation(session, conversationId),
      getAiTiers(session),
      voting ? getFeedbackOptions(session) : Promise.resolve(null),
      hasWallet(context) ? getMyCredits(session) : Promise.resolve(null),
      attaching && conversationId !== null
        ? listAttachments(session, conversationId)
        : Promise.resolve(null),
      // 4c: what the AI may use for me (without it the chat sends no choice and the backend uses its defaults)
      getKnowledge(session),
      // 5c: the tasks to use in one click (without them the chat is the same)
      features.value.pieces.tasks === "on" ? getTasks(session) : Promise.resolve(null),
    ]);
  if (conversation !== null && !conversation.ok) {
    if (conversation.error.kind === "http" && conversation.error.status === 404) notFound();
    return <LoadError />;
  }
  if (!rows.ok) return <LoadError />;
  const usable = tiers.ok
    ? TIER_ORDER.filter((tier) => tiers.value.some((item) => item.tier === tier && item.available))
    : [];
  const levels = usable.length === 0 ? ["standard"] : usable;
  // 4b: how full my conversation, or the new one, is for the first level (a shared one is read only: no meter)
  const measured =
    conversation?.value.readOnly === true
      ? null
      : await getConversationContext(session, conversationId, levels[0] ?? "standard");
  return (
    <>
      <PageHeader title={t("title")} crumbs={await pageCrumbs(HREF)} />
      <ChatScreen
        key={conversationId ?? "new"}
        conversation={conversation?.value ?? null}
        rows={rows.value}
        tiers={levels}
        context={measured?.ok === true ? measured.value : null}
        knowledge={knowledge.ok ? knowledge.value : null}
        available={wallet?.ok === true ? wallet.value.available : null}
        total={wallet?.ok === true ? wallet.value.total : null}
        feedback={options?.ok === true ? options.value : null}
        canDecide={can(context, "ai.update")}
        {...(tasks?.ok === true
          ? {
              tasks: {
                tasks: tasks.value.tasks,
                writer: taskWriterOf(context, tasks.value, knowledge.ok ? knowledge.value : null),
                opened: taskId,
              },
            }
          : {})}
        rights={{ rename: can(context, "ai.update"), remove: can(context, "ai.delete") }}
        sources={{
          attachments: attaching && conversation?.value.readOnly !== true,
          canSave: rag && addsSources(context),
          href: rag && can(context, "rag.get_all") ? SOURCES_HREF : null,
          attached: attached?.ok === true ? attached.value : [],
        }}
      />
    </>
  );
}
