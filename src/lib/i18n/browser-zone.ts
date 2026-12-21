"use client";

import { useSyncExternalStore } from "react";

const noChange = () => () => undefined;
const zoneOfBrowser = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noZoneOnServer = () => undefined;

/**
 * The time zone of the person's own device, for an hour that must read as theirs ("examined at 3:10 PM"). `undefined`
 * while the server draws the page: the first paint uses the zone of the app, and the browser corrects it at once.
 */
export function useBrowserZone(): string | undefined {
  return useSyncExternalStore(noChange, zoneOfBrowser, noZoneOnServer);
}
