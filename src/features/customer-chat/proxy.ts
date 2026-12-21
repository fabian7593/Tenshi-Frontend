import "server-only";

/**
 * What src/proxy.ts needs from the chat for the customers: the headers of its pages. Apart from server.ts so the proxy,
 * which runs on every request, does not load the pages of the chat.
 */
export { embedPolicyOf } from "./embed";
