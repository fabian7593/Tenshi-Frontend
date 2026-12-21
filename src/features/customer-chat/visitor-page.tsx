import { headers } from "next/headers";
import { after } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import { NONCE_HEADER } from "@/lib/security/nonce";
import { VisitorChat } from "./components/visitor-chat";
import { getPublicChat, noteOpened } from "./dal/visitor";
import { embedOriginOf, HOSTED, isPublicKey, visitorLanguageOf } from "./rules";
import { signTicket } from "./ticket";

type Search = Readonly<Record<string, string | string[] | undefined>>;

/** Inside the frame of a website the page is see-through: only the button and the chat show. */
const SEE_THROUGH = ":root{color-scheme:normal}html,body{background:transparent!important}";

/**
 * `/c/<key>`: the chat of a company for its visitors, outside the signed-in app (spec 130, 5.10). In the frame of one of
 * its websites (the script) it starts as a button; opened by itself it is the page of the company, when the company
 * allows it. Anywhere else it says it is not available, and inside a strange frame it shows nothing at all. The language
 * is the one of the browser of the visitor.
 */
export async function VisitorChatPage({ chatKey, search }: { chatKey: string; search: Search }) {
  const requestHeaders = await headers();
  const framed = requestHeaders.get("sec-fetch-dest") === "iframe";
  const nonce = requestHeaders.get(NONCE_HEADER) ?? undefined;
  const config = getConfig();
  const clientIp = clientIpFrom(requestHeaders, config.trustedProxyHops);
  const chat = isPublicKey(chatKey) ? await getPublicChat(chatKey, clientIp) : null;
  const asked = typeof search.origin === "string" ? search.origin : null;
  // Also when it does not show there: the company reads in its screen which address is missing
  if (framed && chat !== null && asked !== null) after(() => noteOpened(chatKey, asked, clientIp));
  const origin =
    chat?.ok === true
      ? embedOriginOf({
          destination: requestHeaders.get("sec-fetch-dest"),
          asked,
          origins: chat.value.origins,
          hostedPage: chat.value.hostedPage,
        })
      : null;
  if (chat?.ok !== true || origin === null) {
    if (framed) return <style nonce={nonce}>{SEE_THROUGH}</style>;
    const t = await getTranslations("customerChat.visitor");
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="flex max-w-sm flex-col gap-2 text-center" data-testid="chat-closed">
          <h1 className="m-0 font-display text-xl font-semibold">{t("closed.title")}</h1>
          <p className="m-0 text-sm text-muted">{t("closed.body")}</p>
        </div>
      </main>
    );
  }
  const embedded = origin !== HOSTED;
  return (
    <>
      {embedded ? <style nonce={nonce}>{SEE_THROUGH}</style> : null}
      <main className={embedded ? "" : "mx-auto flex min-h-dvh max-w-2xl flex-col sm:py-6"}>
        <VisitorChat
          ticket={signTicket({ key: chatKey, origin }, config.sessionKeys)}
          chatKey={chatKey}
          mode={embedded ? "embed" : "page"}
          parentOrigin={embedded ? origin : null}
          look={{
            name: chat.value.name,
            greeting: chat.value.greeting,
            color: chat.value.color,
            maxChars: chat.value.maxMessageChars,
          }}
          language={visitorLanguageOf(await getLocale())}
        />
      </main>
    </>
  );
}
