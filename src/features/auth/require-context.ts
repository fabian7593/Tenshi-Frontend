import "server-only";
import { requireContext as requireContextWith } from "@/lib/session/server";
import { loadSessionContext } from "./dal/context";

/** Session and context of the request for pages and actions (redirects to sign-in when there is no session). */
export const requireContext = () => requireContextWith(loadSessionContext);
