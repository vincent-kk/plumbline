/** Measures how far a wall leans from the vertical. */
export interface Wall {
  readonly height: number;
  readonly top: number;
  readonly bottom: number;
}

/** Gives the lean in degrees; positive when the top leans right. */
export function leanOf(wall: Wall): number {
  const offset = wall.top - wall.bottom;
  return (Math.atan2(offset, wall.height) * 180) / Math.PI;
}

/** Tells whether the wall stands true. */
export function isPlumb(wall: Wall, tolerance = 0.5): boolean {
  return Math.abs(leanOf(wall)) <= tolerance;
}
