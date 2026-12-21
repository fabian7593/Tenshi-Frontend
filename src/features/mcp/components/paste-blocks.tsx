"use client";

import { useTranslations } from "next-intl";
import { CopyButton, InlineAlert, Tabs } from "@/components/ui";
import { pasteBlocksOf, serverLabelOf } from "../rules";

/** A block to paste, with its copy button. */
function Block({ value, name }: { value: string; name: string }) {
  const t = useTranslations("mcp.paste");
  return (
    <div className="relative">
      <pre
        className="max-h-64 overflow-auto rounded-md border border-border bg-surface-2 p-3 pe-12 font-mono text-[12px] leading-relaxed"
        data-testid={`mcp-block-${name}`}
      >
        {value}
      </pre>
      <CopyButton
        value={value}
        label={t("copyBlock")}
        copiedLabel={t("copied")}
        className="absolute end-1.5 top-1.5"
      />
    </div>
  );
}

/** The steps of one assistant, in order. */
function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="m-0 flex list-decimal flex-col gap-1 ps-5 text-sm">
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  );
}

/**
 * What a person pastes into each assistant, with their key already inside: Claude Desktop, Cursor and ChatGPT. The ChatGPT
 * app only connects with a sign-in (OAuth) today, which the app does not offer yet: it says so in plain words, and gives
 * the block a developer uses with the OpenAI API.
 */
export function PasteBlocks({ url, token }: { url: string; token: string }) {
  const t = useTranslations("mcp.paste");
  const blocks = pasteBlocksOf(url, token, serverLabelOf(url));
  return (
    <Tabs
      label={t("label")}
      items={[
        {
          value: "claude",
          label: "Claude Desktop",
          content: (
            <div className="flex flex-col gap-3 pt-3">
              <Steps steps={[t("claude.one"), t("claude.two"), t("claude.three")]} />
              <Block value={blocks.claude} name="claude" />
              <p className="text-[13px] text-muted">{t("claude.needs")}</p>
            </div>
          ),
        },
        {
          value: "cursor",
          label: "Cursor",
          content: (
            <div className="flex flex-col gap-3 pt-3">
              <Steps steps={[t("cursor.one"), t("cursor.two"), t("cursor.three")]} />
              <Block value={blocks.cursor} name="cursor" />
            </div>
          ),
        },
        {
          value: "chatgpt",
          label: "ChatGPT",
          content: (
            <div className="flex flex-col gap-3 pt-3">
              <InlineAlert tone="info">{t("chatgpt.notYet")}</InlineAlert>
              <p className="text-sm">{t("chatgpt.developers")}</p>
              <Block value={blocks.openai} name="openai" />
            </div>
          ),
        },
      ]}
    />
  );
}
