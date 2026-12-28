import { type Wall, leanOf, isPlumb, heightOf } from './plumb';

/** The walls of a house, in the order in which they were measured, with the roof that they carry. */
export interface House {
  readonly walls: readonly Wall[];
  readonly roof: { readonly weight: number };
}

const HEAVY = 1200;

/** Gives the walls that have to be set upright before the roof can stand on them. */
export function wallsToMend(house: House): readonly Wall[] {
  const limit = house.roof.weight > HEAVY ? 0.2 : 0.5;
  return house.walls.filter((wall) => {
    if (isPlumb(wall, limit)) {
      return false;
    }
    return heightOf(wall) > 1;
  });
}

export function worstLean(house: House): number {
  return Math.max(...house.walls.map(leanOf));
}
