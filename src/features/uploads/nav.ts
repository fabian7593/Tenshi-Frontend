import type { NavEntry } from "@/lib/session";

export const FILES_HREF = "/platform/files";

/**
 * The menu entries of the files (spec 130, d5). People have no "Files" entry: their uploads show in the tray while they
 * go up. The super admin sees the storage of the platform and its limits under Operations.
 */
export const uploadsNav: NavEntry[] = [
  {
    id: "platform.files",
    group: "operations",
    area: "platform",
    labelKey: "uploads.nav.files",
    icon: "disk",
    href: FILES_HREF,
    module: "uploads",
    requires: { anyOf: ["upload.storage"] },
    order: 40,
    mobile: "more",
  },
];
