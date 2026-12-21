/**
 * The code of something a person names (a role, a notification): lowercase letters and digits joined with `_`, without
 * accents. Nobody types a code; a name without any letter or digit of the alphabet (日本語) gets `fallback`. `attempt`
 * starts at 1: from 2 on it adds the number, for a code that is already taken.
 */
export function codeFromName(name: string, fallback: string, attempt = 1, max = 60): string {
  const suffix = attempt === 1 ? "" : `_${String(attempt)}`;
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, max - suffix.length)
    .replace(/_+$/g, "");
  return `${base === "" ? fallback : base}${suffix}`;
}
