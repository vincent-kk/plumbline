import { turnAround } from './segments.mjs';

const HALF = Math.PI / 2;
/** The place beside another one, at an angle. */
const beside = ([x, y], angle, distance) => [
  x + distance * Math.cos(angle),
  y + distance * Math.sin(angle),
];
/** An angle between -180 and 180 degrees. */
const small = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Gives the points of a segment, as TrueType has them: on the curve, or beside it to pull it.
 * @param offset - How far beside the segment the points are, to the left of its way as it is seen.
 */
function pointsAlong({ at, cuts, turn }, offset) {
  const place = (t) => beside(at(t), turn(t) - HALF, offset);
  const points = [{ place: place(0), isOn: true }];
  for (let i = 0; i < cuts; i += 1) {
    const [from, to] = [i / cuts, (i + 1) / cuts];
    const [a, b] = [place(from), place(to)];
    const [bend, reach] = [
      Math.sin(turn(to) - turn(from)),
      Math.hypot(b[0] - a[0], b[1] - a[1]),
    ];
    const way =
      ((b[0] - a[0]) * Math.sin(turn(to)) -
        (b[1] - a[1]) * Math.cos(turn(to))) /
      bend;
    // The two ways meet there. A piece that is all but straight, or bends both ways, is drawn straight.
    if (Math.abs(bend) > 1e-4 && way > 0 && way < reach) {
      points.push({ place: beside(a, turn(from), way), isOn: false });
    }
    points.push({ place: b, isOn: true });
  }
  return cuts === 0 ? [...points, { place: place(1), isOn: true }] : points;
}

/** The points on one side of segments that follow each other, round where they turn away from that side. */
function side(segments, offset, isClosed) {
  return segments.flatMap((segment, at) => {
    const next = segments[at + 1] ?? (isClosed ? segments[0] : undefined);
    const points = pointsAlong(segment, offset);
    const start = segment.turn(1) - HALF;
    const sweep =
      next === undefined ? 0 : small(next.turn(0) - segment.turn(1));
    return sweep > 1e-6 && offset > 0
      ? [
          ...points,
          ...pointsAlong(turnAround(segment.at(1), offset, start, sweep), 0),
        ]
      : points;
  });
}

const backwards = ({ at, cuts, turn }) => ({
  ...{ cuts, at: (t) => at(1 - t) },
  turn: (t) => turn(1 - t) + Math.PI,
});

/** Twice the area inside of points, above 0 when they go around to the right as they are seen. */
const areaOf = (points) =>
  points.reduce((sum, { place: [x, y] }, at) => {
    const [nextX, nextY] = points[(at + 1) % points.length].place;
    return sum + x * nextY - nextX * y;
  }, 0);

/**
 * Gives the outlines of a shape. They can overlap, and all go around to the right but the holes of a filled path, so that what is
 * inside of any of them is filled.
 * @param shape - One of `readDrawing`.
 * @throws When a line goes all the way around something that is not filled.
 */
export function outlines({ isFilled, lineWidth, parts }) {
  const half = lineWidth / 2;
  if (!isFilled && parts.some(({ isClosed }) => isClosed)) {
    throw new Error('the font cannot have a line around an empty place');
  }
  if (!isFilled) {
    return parts.map(({ segments }) => {
      const back = segments.toReversed().map(backwards);
      const end = (all) => {
        const last = all.at(-1);
        return pointsAlong(
          turnAround(last.at(1), half, last.turn(1) - HALF, Math.PI),
          0,
        );
      };
      return [
        ...[...side(segments, half, false), ...end(segments)],
        ...[...side(back, half, false), ...end(back)],
      ];
    });
  }
  const area = parts.reduce(
    (sum, { segments }) => sum + areaOf(side(segments, 0, true)),
    0,
  );
  return parts.map(({ segments }) =>
    side(
      area > 0 ? segments : segments.toReversed().map(backwards),
      half,
      true,
    ),
  );
}
