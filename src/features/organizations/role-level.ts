import type { CompanyRole } from "./roles-rules";

/**
 * The level of a role said in words. The backend orders the roles with a number (who is above manages who is below), and
 * a number says nothing to a person: the screens say the names of the roles that stay below, and a new role is placed
 * among the ones the company has.
 */

export type RoleInLadder = Pick<CompanyRole, "code" | "name" | "level">;

export interface LevelChoice {
  level: number;
  /** The names of the roles below this place, the highest first. */
  below: string[];
  /** The name of the role that has exactly this level, when there is one. */
  same: string | null;
}

/** The names of the roles below a level, the highest first. */
export const namesBelow = (roles: readonly RoleInLadder[], level: number): string[] =>
  [...roles]
    .filter((role) => role.level < level)
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
    .map((role) => role.name);

/**
 * The places a role can take among the others of the company, from the lowest to the highest: one between each two roles
 * with room between them, inside the levels the person may give. The place that holds `current` keeps that level (saving
 * without moving the role changes nothing); a level shared with another role is a place of its own.
 */
export function levelChoices(
  roles: readonly RoleInLadder[],
  range: { min: number; max: number },
  current: { code: string | null; level: number },
): LevelChoice[] {
  const others = roles.filter((role) => role.code !== current.code);
  const taken = [...new Set(others.map((role) => role.level))].sort((a, b) => a - b);
  const edges = [range.min - 1, ...taken.filter((level) => level >= range.min), range.max + 1];
  const levels: number[] = [];
  for (let index = 0; index + 1 < edges.length; index += 1) {
    const from = (edges[index] ?? 0) + 1;
    const to = Math.min((edges[index + 1] ?? 0) - 1, range.max);
    if (from > to) continue;
    const holdsIt = current.level >= from && current.level <= to;
    levels.push(holdsIt ? current.level : Math.floor((from + to) / 2));
  }
  if (taken.includes(current.level)) levels.push(current.level);
  return [...new Set(levels)]
    .sort((a, b) => a - b)
    .map((level) => ({
      level,
      below: namesBelow(others, level),
      same: others.find((role) => role.level === level)?.name ?? null,
    }));
}
