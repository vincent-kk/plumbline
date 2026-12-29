import type { Reading } from '../types';
import { judgeGrowth, type Verdict } from './judgeGrowth';

/** What a user does in ten minutes is about one round. */
export const ROUNDS_EACH_HOUR = 6;

/** The memories that are judged. Those of whole processes go up and down with what V8 and Chromium keep, and are only told. */
const JUDGED = ['heap', 'outside', 'pages'] as const;
const TOLD = ['process', 'drawing'] as const;
const MB = 1024 * 1024;

const inMb = (bytes: number) => (bytes / MB).toFixed(1);
const inKb = (bytes: number) => (bytes / 1024).toFixed(0);

/** What the readings of one run say. */
export interface ToldMemory {
  readonly lines: readonly string[];
  /** The last line: what grows, or how much could grow without being noticed. */
  readonly end: string;
  readonly isGrowing: boolean;
}

/** Tells in lines what the readings of one run say. */
export function tellMemory(readings: readonly Reading[]): ToldMemory {
  const judged = (name: keyof Reading['memory']) => {
    const bytes = readings.map(({ memory }) => memory[name]);
    return { name, bytes, ...judgeGrowth(bytes) };
  };
  const lineOf = (
    { bytes, error, name, perRound }: ReturnType<typeof judged>,
    word: Verdict | 'told only',
  ) =>
    `MEMORY ${name}: ${word}, ${inMb(bytes[0] ?? 0)} to ${inMb(bytes.at(-1) ?? 0)} MB, ${inKb(perRound)} KB a round (give or take ${inKb(3 * error)}), ${inMb(perRound * ROUNDS_EACH_HOUR)} MB an hour`;
  const ours = JUDGED.map(judged);
  const growing = ours.filter(({ verdict }) => verdict === 'grows');
  const names = [
    ...new Set(readings.flatMap(({ counts }) => Object.keys(counts))),
  ];
  const middle = readings[Math.floor(readings.length / 3)];
  const mostOf = ours.map(
    ({ most, name }) =>
      // Rounded up, or it would promise more than was seen.
      `${name}: no more than ${Math.ceil(most / 1024)} KB a round, ${(Math.ceil((10 * most * ROUNDS_EACH_HOUR) / MB) / 10).toFixed(1)} MB an hour`,
  );
  return {
    lines: [
      ...ours.map((one) => lineOf(one, one.verdict)),
      ...TOLD.map((name) => lineOf(judged(name), 'told only')),
      ...names.map((name) => {
        const [first, then, last] = [readings[0], middle, readings.at(-1)].map(
          (one) => one?.counts[name] ?? 0,
        );
        return `MEMORY_COUNT ${name}: ${first} at first, ${then} after a third, ${last} at the end`;
      }),
    ],
    end:
      growing.length > 0
        ? `MEMORY_GROWS ${growing.map(({ name }) => name).join(', ')}`
        : ours.some(({ verdict }) => verdict === 'too-short')
          ? `MEMORY_TOO_SHORT ${readings.length} rounds only show that everything runs`
          : `MEMORY_OK ${mostOf.join('; ')}`,
    isGrowing: growing.length > 0,
  };
}
