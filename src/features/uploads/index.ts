/**
 * The uploads (spec 130, d5): the tray every signed-in page has, and what other screens use to send a file through it
 * or to show their own upload in it. The page of the super admin and the route of the parts: `server.ts`.
 */
export { uploadsNav } from "./nav";
export { UploadTray } from "./components/upload-tray";
export { trackFetch, trackUpload, useTray, type TrackedUpload } from "./tray-store";
export { cancelUpload, startUpload } from "./tray-engine";
export type { TrayItem } from "./rules";
