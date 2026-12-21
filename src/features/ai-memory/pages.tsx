import "server-only";
import { notFound } from "next/navigation";
import { LoadError } from "@/components/ui";
import { can, hasModule, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage } from "@/features/home";
import { MemoryManager } from "./components/memory-manager";
import { getCompanyMemory, getMemory, isOff } from "./dal/memory";
import {
  COMPANY_MEMORY_PERMISSION,
  MEMORY_HREF,
  MEMORY_PERMISSION,
  type ChatMemorySettings,
  type CompanyMemory,
} from "./memory-rules";

/**
 * `/account/memory`, "What the AI remembers" (phase 4, 5.9): a tab of the account. It exists only with the module `ai`
 * and the memory on (404 otherwise: the mode of the platform is off, or its chat); the menu shows it to who holds
 * `ai.memory`. What it lists is mine in the company I am in now.
 */
export async function MemoryPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(MEMORY_HREF);
  if (access === null) return <NoAccess />;
  const memory = await getMemory(access.session);
  if (!memory.ok) {
    if (isOff(memory.error)) notFound();
    return <LoadError />;
  }
  return (
    <MemoryManager
      initial={memory.value}
      companyName={context.tenancy === "multi" ? (context.organization?.name ?? null) : null}
    />
  );
}

/**
 * What the chat needs of the memory of the person, read with the page ([conversationId]: the one it opens). null when the
 * memory does not exist for them (no module, no permission, the memory off): the chat then shows nothing of it.
 */
export async function chatMemoryOf(
  session: SessionData,
  context: SessionContext,
  conversationId: string | null,
): Promise<ChatMemorySettings | null> {
  if (!hasModule(context, "ai") || !can(context, MEMORY_PERMISSION)) return null;
  const memory = await getMemory(session, conversationId);
  if (!memory.ok) return null;
  return {
    mode: memory.value.mode,
    active: memory.value.active,
    maxChars: memory.value.limits.maxChars,
    conversationId,
    chatPrivate: memory.value.chatPrivate ?? false,
  };
}

/** The switch of the memory of the company for its page of the AI; null when it is not shown (no permission, off). */
export async function companyMemoryOf(
  session: SessionData,
  context: SessionContext,
): Promise<CompanyMemory | null> {
  if (context.organization === null || !can(context, COMPANY_MEMORY_PERMISSION)) return null;
  const company = await getCompanyMemory(session);
  return company.ok ? company.value : null;
}
