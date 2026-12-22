import type { Role } from "./dal/roles";

/**
 * Where a role goes among the others. A person never writes a level (1 to 99): they pick the role it goes under, and the
 * number is worked out here. The backend checks the level again.
 */
export interface Position {
  /** The level the role gets there. */
  level: number;
  /** The role right above, or `null` for the top (right below the person who makes it). */
  above: string | null;
  /** The role right below, or `null` for the bottom. */
  below: string | null;
  /** The level of the role right below (0 at the bottom). */
  bottom: number;
}

type Rung = Pick<Role, "name" | "level">;

/** The places a role of `actorLevel` can offer, the highest first. A role with no room under it is not offered. */
export function positionsOf(roles: readonly Rung[], actorLevel: number): Position[] {
  const ladder = roles
    .filter((role) => role.level < actorLevel && role.level > 0)
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
  const steps = [...new Set(ladder.map((role) => role.level))];
  const nameAt = (level: number) =>
    ladder
      .filter((role) => role.level === level)
      .map((role) => role.name)
      .join(", ");
  const edges = [actorLevel, ...steps, 0];
  const positions: Position[] = [];
  for (let index = 0; index < edges.length - 1; index += 1) {
    const top = edges[index] ?? 0;
    const bottom = edges[index + 1] ?? 0;
    if (top - bottom < 2) continue;
    positions.push({
      level: Math.floor((top + bottom) / 2),
      above: index === 0 ? null : nameAt(top),
      below: bottom === 0 ? null : nameAt(bottom),
      bottom,
    });
  }
  return positions;
}

/** The positions with the one a role already has keeping its own level, so saving without moving it changes nothing. */
export function withCurrent(
  positions: readonly Position[],
  current: number | undefined,
): Position[] {
  if (current === undefined) return [...positions];
  const own = positions.findIndex((position) => current > position.bottom);
  return positions.map((position, index) =>
    index === own ? { ...position, level: current } : position,
  );
}
