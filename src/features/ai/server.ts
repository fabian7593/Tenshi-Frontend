/** What other features read of the AI on the server: the pieces a person finds and the margins of the plans. */
export { getAiFeatures, getAiMargins } from "./dal/ai";
export type { MarginsReport } from "./dal/ai";
export type { AiFeaturesView } from "./rules";
/** The live answer of the chat, passed on by the route `POST /ai/chat/stream`. */
export { handleChatStream } from "./chat-stream";
/** A file added to the sources, passed on by the route `POST /ai/sources/upload`. */
export { handleSourceUpload } from "./sources-upload";
export { handleAttachmentUpload } from "./chat-attachment-upload";
/** Step 5: the progress of a run of an agent, passed on by the route `GET /ai/runs/<id>/events`. */
export { handleRunEvents } from "./run-events";
