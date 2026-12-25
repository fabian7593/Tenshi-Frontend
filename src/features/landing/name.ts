/** `{name}` in the words of the landing is the name of the SaaS (`BRAND.NAME`): it is written in one place. Pure. */
export function withName<T>(value: T, name: string): T {
  if (typeof value === "string") return value.replaceAll("{name}", name) as T;
  if (Array.isArray(value)) return value.map((item: unknown) => withName(item, name)) as T;
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, withName(item as unknown, name)]),
    ) as T;
  return value;
}
