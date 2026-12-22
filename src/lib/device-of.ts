/**
 * The device of a session as the person reads it: the words of the backend ("Chrome · Windows"). When it says none
 * (a script, a program it does not know) the screen says "unknown device", never the raw text the program sent. A backend
 * that does not send the words yet gives that raw text.
 */
export const deviceOf = (row: {
  device?: string | null | undefined;
  user_agent?: string | null | undefined;
}): string => (row.device === undefined ? row.user_agent : row.device) ?? "";
