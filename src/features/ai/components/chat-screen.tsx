"use client";

import { usePathname } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { withAnswering } from "../answering-rules";
import { ChatView } from "./chat-view";

export type { ChatSources } from "./chat-context-bar";

const HREF = "/ai/chat";

/**
 * The chat of a page. A new conversation takes its address without loading the page again, so "New conversation" (or
 * "Chat" in the menu) goes back to the same page: then the screen starts again, empty, and the conversation that was
 * there goes on by itself (3.1.27: its answer is saved and the list says when it is there).
 *
 * The list is kept here and not in each conversation: going back to the same page may bring the list it had before the
 * question, and a conversation that is not in the list looks lost (and is asked, and paid, again).
 */
export function ChatScreen({
  rows: firstRows,
  ...props
}: Omit<ComponentProps<typeof ChatView>, "onNew" | "onRows">) {
  const pathname = usePathname();
  const [rows, setRows] = useState(firstRows);
  // The page brought the list again: what answers now stays although the list was read just before it was asked
  const [brought, setBrought] = useState(firstRows);
  if (brought !== firstRows) {
    setBrought(firstRows);
    setRows((list) => withAnswering(firstRows, list));
  }
  const [at, setAt] = useState({ pathname, round: 0 });
  if (at.pathname !== pathname) {
    const isNew = props.conversation === null && pathname === HREF;
    setAt({ pathname, round: isNew ? at.round + 1 : at.round });
  }
  return (
    <ChatView
      key={at.round}
      {...props}
      rows={rows}
      onRows={setRows}
      // Before its answer begins the conversation is still in the address of a new one: nothing else tells them apart
      onNew={() => {
        if (props.conversation === null && pathname === HREF)
          setAt({ pathname, round: at.round + 1 });
      }}
    />
  );
}
