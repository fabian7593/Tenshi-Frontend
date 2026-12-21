import { widgetResponse } from "@/features/customer-chat/server";

/** The script a company pastes in its website: it opens the chat in a frame (spec 130, 5.10). */
export function GET(): Response {
  return widgetResponse();
}
