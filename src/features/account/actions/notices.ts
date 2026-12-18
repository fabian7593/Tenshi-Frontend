"use server";

import { z } from "zod";
import { NOTICE_CHANNELS, type AccountState, type NoticeChannel } from "../schemas";
import { saveNoticeChoice } from "../dal/notices";
import { actionContext, stateOf } from "./state";

const choiceSchema = z.object({
  topic: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  channel: z.enum(NOTICE_CHANNELS),
  on: z.boolean(),
});

/** Turns one channel of one topic on or off, always for the person who is signed in. */
export async function setNoticeChoiceAction(choice: {
  topic: string;
  channel: NoticeChannel;
  on: boolean;
}): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "notAllowed" };
  const parsed = choiceSchema.safeParse(choice);
  if (!parsed.success) return { error: "invalid" };
  const result = await saveNoticeChoice(access.session, parsed.data);
  return result.ok ? { ok: true } : stateOf(result.error);
}
