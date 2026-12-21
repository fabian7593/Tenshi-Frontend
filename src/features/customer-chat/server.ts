import "server-only";

/** The chat for the customers (spec 130, 5.10), server side: its pages. The proxy uses ./proxy.ts. */
export { CustomerChatPage } from "./page";
export { VisitorChatPage } from "./visitor-page";
export { widgetResponse } from "./widget";
