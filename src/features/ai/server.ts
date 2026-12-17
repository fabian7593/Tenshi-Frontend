/** The pages of the AI. */
export { OrgAiPage } from "./ai-page";
export { ChatPage } from "./chat-page";
export { SourcesPage } from "./sources-page";
export { TasksPage } from "./tasks-page";
export { PlatformAiPage } from "./platform-page";
export { AgentsPage, AgentStartPage, RunPage, RunsPage } from "./agents-page";
/** The tasks a person may use: the schedules run them by themselves, and keep there the one written in their window. */
export { deleteTask, getTasks, saveTask } from "./dal/tasks";
export { getKnowledge } from "./dal/knowledge";
/** What other features read of the AI on the server: the pieces a person finds and the margins of the plans. */
export { getAiFeatures, getAiMargins } from "./dal/ai";
export type { MarginsReport } from "./dal/ai";
export type { AiFeaturesView } from "./rules";
/** The live answer of the chat, passed on by the route `POST /ai/chat/stream`. */
export { handleChatStream } from "./chat-stream";
/** A file added to the sources, passed on by the route `POST /ai/sources/upload`. */
export { handleSourceUpload } from "./sources-upload";
export { handleAttachmentUpload } from "./chat-attachment-upload";
/** The file of a source or of an attachment, passed on by the route `POST /ai/sources/file`. */
export { handleFileDownload } from "./file-download";
/** Step 5: the progress of a run of an agent, passed on by the route `GET /ai/runs/<id>/events`. */
export { handleRunEvents } from "./run-events";
