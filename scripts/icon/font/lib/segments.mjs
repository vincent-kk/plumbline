/**
 * The pieces of a path. Each has `at(t)`, the place between 0 and 1, `turn(t)`, the angle in which it goes there, and `cuts`,
 * the number of simple curves that come close enough to it, 0 for a straight line.
 */

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const CUTS_OF_CURVE = 6;
/** The largest part of a circle that is one simple curve. */
const ARC_CUT = Math.PI / 8;

/** A straight line. */
export const line = (from, to) => ({
  at: (t) => mix(from, to, t),
  turn: () => angle(from, to),
  cuts: 0,
});

/** A cubic Bézier curve. */
export function curve(from, one, two, to) {
  const at = (t) => {
    const [a, b, c] = [mix(from, one, t), mix(one, two, t), mix(two, to, t)];
    return mix(mix(a, b, t), mix(b, c, t), t);
  };
  return {
    at,
    // Near the ends too, where a handle can have no length.
    turn: (t) => angle(at(Math.max(0, t - 1e-4)), at(Math.min(1, t + 1e-4))),
    cuts: CUTS_OF_CURVE,
  };
}

/** A part of a circle around a middle, from an angle on by `sweep`. */
export const turnAround = ([x, y], radius, start, sweep) => ({
  at: (t) => [
    x + radius * Math.cos(start + sweep * t),
    y + radius * Math.sin(start + sweep * t),
  ],
  turn: (t) => start + sweep * t + (Math.sign(sweep) * Math.PI) / 2,
  cuts: Math.max(1, Math.ceil(Math.abs(sweep) / ARC_CUT)),
});

/**
 * The part of a circle between two places, by the rules of SVG.
 * @param isLarge - Whether it is the longer way.
 * @param isRight - Whether the angle grows on the way.
 */
export function arc(from, to, given, isLarge, isRight) {
  const half = Math.hypot(to[0] - from[0], to[1] - from[1]) / 2;
  const radius = Math.max(given, half);
  const away = Math.sqrt(radius ** 2 - half ** 2);
  const across =
    angle(from, to) + (isLarge === isRight ? -1 : 1) * (Math.PI / 2);
  const [x, y] = mix(from, to, 0.5);
  const middle = [x + away * Math.cos(across), y + away * Math.sin(across)];
  const start = angle(middle, from);
  const whole = 2 * Math.PI;
  const way = (((angle(middle, to) - start) % whole) + whole) % whole;
  return turnAround(middle, radius, start, isRight ? way : way - whole);
}
