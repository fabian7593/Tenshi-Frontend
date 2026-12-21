import type { NavEntry } from "@/lib/session";
import { notificationNav as generated } from "./nav.generated";

/** The generated entry, in the Operations group of the platform menu (spec 130, d3). */
export const notificationNav: NavEntry[] = generated.map((entry) => ({
  ...entry,
  group: "operations",
}));
