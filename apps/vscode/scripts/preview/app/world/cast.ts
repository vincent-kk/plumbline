import { HOSTILE_TEXTS } from '@plumbline/core/src/__tests__/helpers/hostileTexts';
import type { HistoryEntry } from '@plumbline/core/src/tools/blame-engine/history/types/history';

/** The present of every scene: noon in UTC, so that a date is the same in most time zones. */
export const NOW = Date.UTC(2026, 11, 22, 12) / 1000;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** A made-up author; no address can exist. */
const author = (name: string) => ({
  authorName: name,
  authorEmail: `${name.toLowerCase().replaceAll(' ', '.')}@example.invalid`,
});
const ANN = author('Ann Example');
const BO = author('Bo Sample');
const CHO = author('Cho Placeholder');

/** The name of the user, and the address by which a scene makes the commits of Cho Placeholder the user's own. */
export const OWN_NAME = CHO.authorName;
export const OWN_EMAIL = CHO.authorEmail;

/** Fills a full commit id with two digits, so that its short form is easy to tell. */
const id = (digits: string) => digits.repeat(20);

/** A commit with its whole message, when it says more than its first line. */
export interface CastCommit extends HistoryEntry {
  readonly body?: string;
}

const commit = (
  digits: string,
  who: ReturnType<typeof author>,
  age: number,
  summary: string,
  body?: string,
): CastCommit => ({
  commit: id(digits),
  ...who,
  authorTime: NOW - age,
  summary,
  ...(body !== undefined && { body }),
});

/** Why the lean is measured in another way, as most scenes of the hover tell it. */
const REASONS = [
  'The sign of the offset was the wrong way round, so a wall that leaned to the right read as one that leaned to the left. The top is now taken against the bottom, as the drawing in the manual does.',
  'Found while looking into #9.',
];

/** The cursor's line before and after its commit. */
export const LEAN_DIFF = {
  removed: '  const offset = wall.bottom - wall.top;',
  added: '  const offset = wall.top - wall.bottom;',
};

/** The commits of the pictures of the page in the marketplace, with ids that look like those of a repository. */
const PICTURED = {
  walls: {
    ...commit('', BO, 910 * DAY, 'Describe a wall by three measures'),
    commit: '7d20c4b9e1f3586a0c9be274d1f86305a7e2c941',
  },
  upright: {
    ...commit('', CHO, 300 * DAY, 'Tell whether a wall stands true (#21)'),
    commit: 'e84b1f6c02d7a95384fe0b6d21c7a93f58b04e1d',
  },
  measured: {
    ...commit(
      '',
      ANN,
      3 * DAY,
      'Measure from the bottom (#34)',
      'A wall that leaned to the right read as one that leaned to the left, because its offset had the wrong sign.',
    ),
    commit: '5e1c9a3f7b20d846e9c15af3720bd68e41f7a9c2',
  },
  houses: {
    ...commit('', BO, 900 * DAY, 'Describe a house by its walls'),
    commit: '1b96e0d35fa7c2483e60d9b7f415c82a96d3e07b',
  },
  roof: {
    ...commit('', CHO, 340 * DAY, 'Let a house carry a roof (#18)'),
    commit: 'c3f7082a6be1495dd07c3e8f1a2b9645e8d07f31',
  },
  mend: {
    ...commit('', ANN, 120 * DAY, 'List the walls to mend (#27)'),
    commit: '94ad5be3170c6f82b5e94d017a3cf6280d5b1e7c',
  },
  worst: {
    ...commit('', BO, 40 * DAY, 'Give the worst lean of a house (#29)'),
    commit: '2f8c61d7e09b354ac7d1f0826e3b95a4170cd8f6',
  },
  heavy: {
    ...commit('', CHO, 12 * DAY, 'Ask more of a wall under a heavy roof (#31)'),
    commit: 'b07e93c45d1a6f28e3b8c07d9f5214ea6b80d3c5',
  },
  low: {
    ...commit(
      '',
      ANN,
      3 * HOUR,
      'Skip low walls (#42)',
      'The roof stands on the tall walls alone, so a wall that is lower than a step needs no mending.',
    ),
    commit: '6a3df18e94c7b0525fd8e6a13b7c092d4e95f0b8',
  },
} as const satisfies Record<string, CastCommit>;

/** Every commit the scenes show. All of it is invented. */
export const CAST = {
  wall: commit('a1', BO, 200 * DAY, 'Describe a wall by three measures'),
  lean: commit('b2', ANN, 3 * DAY, 'Measure the lean from the bottom'),
  plumb: commit('c3', CHO, 20 * DAY, 'Tell whether a wall stands true'),
  long: commit(
    'd4',
    ANN,
    5 * DAY,
    'Measure the lean from the bottom of the wall and not from the middle of it',
  ),
  marks: commit(
    'e5',
    BO,
    9 * DAY,
    'Fix `$(zap)`, *stars*, <b>tags</b> and [links](https://example.invalid)',
  ),
  revert: commit(
    'f6',
    ANN,
    DAY,
    'Revert "Measure the lean from the bottom"',
    `This reverts commit ${id('b2')}.`,
  ),
  explained: commit(
    'a7',
    ANN,
    3 * DAY,
    'Measure the lean from the bottom (#12)',
    REASONS.join('\n\n'),
  ),
  unnumbered: commit(
    'a8',
    ANN,
    3 * DAY,
    'Measure the lean from the bottom of a wall',
    REASONS.join('\n\n'),
  ),
  twoLines: commit(
    'a9',
    ANN,
    3 * DAY,
    'Measure the lean from the bottom of the wall and not from the middle of it, as the drawing in the manual does (#12)',
    REASONS.join('\n\n'),
  ),
  paragraphs: commit(
    'aa',
    ANN,
    3 * DAY,
    'Measure the lean from the bottom, for every wall (#12)',
    [
      ...REASONS,
      ...Array.from(
        { length: 6 },
        (_, at) =>
          `Paragraph ${at + 1} of the reasons. Every wall of the sample was measured again with a plumb line, and the numbers of the two ways agree to the first decimal place.`,
      ),
    ].join('\n\n'),
  ),
  korean: commit(
    'ab',
    ANN,
    3 * DAY,
    '벽의 기울기를 아래쪽부터 잰다 (#12)',
    '어긋난 거리의 부호가 거꾸로여서, 오른쪽으로 기운 벽이 왼쪽으로 기운 것처럼 읽혔다. 이제 설명서의 그림처럼 위쪽을 아래쪽에 견주어 잰다. 표본의 벽을 모두 다시 재어 두 방법의 값이 같은 것을 확인했다.',
  ),
  longKorean: commit(
    'bd',
    ANN,
    3 * DAY,
    '벽의 기울기를 아래쪽부터 재고, 설명서의 그림도 같은 방향으로 다시 그린다 (#12)',
  ),
  unspaced: commit(
    'ad',
    ANN,
    3 * DAY,
    '壁の傾きを下から測る (#12)',
    `${'壁の傾きの符号が逆だったので、右に傾いた壁が左に傾いたように読まれていた。'.repeat(4)}\n\nhttps://example.invalid/${'a-long-way/'.repeat(12)}`,
  ),
  foreign: commit(
    'ac',
    author('Ann *Example* $(zap)'),
    3 * DAY,
    'Fix <b>#12</b>, plumb/level#3 and $(flame) [here](command:x)',
    'Since a1a1a1a, not deadbee. See https://example.invalid/a_(b)?c=1.',
  ),
  longTitle: commit(
    'bb',
    ANN,
    3 * DAY,
    `Measure the lean ${'from the bottom of the wall and not from the middle '.repeat(12)}(#12)`,
    REASONS.join('\n\n'),
  ),
  longName: commit(
    'bc',
    author('Ann Example of the Society for the Measurement of Walls'),
    3 * DAY,
    'Measure the lean from the bottom (#12)',
    REASONS.join('\n\n'),
  ),
  hostile: commit(
    'ae',
    author(HOSTILE_TEXTS[5] ?? ''),
    3 * DAY,
    HOSTILE_TEXTS[0] ?? '',
    HOSTILE_TEXTS.join('\n\n'),
  ),
  hostileLink: commit(
    'af',
    author(HOSTILE_TEXTS[1] ?? ''),
    3 * DAY,
    HOSTILE_TEXTS[8] ?? '',
    HOSTILE_TEXTS.slice(3).join('\n\n'),
  ),
  hostileIcon: commit(
    'ba',
    author(HOSTILE_TEXTS[2] ?? ''),
    3 * DAY,
    HOSTILE_TEXTS[3] ?? '',
    HOSTILE_TEXTS.slice(6).join('\n\n'),
  ),
  now: commit('01', ANN, 20, 'Change made just now'),
  minutes: commit('02', ANN, 5 * MINUTE, 'Change made some minutes ago'),
  hours: commit('03', BO, 3 * HOUR, 'Change made some hours ago'),
  yesterday: commit('04', BO, 30 * HOUR, 'Change made yesterday'),
  days: commit('05', CHO, 12 * DAY, 'Change made some days ago'),
  months: commit('06', ANN, 65 * DAY, 'Change made some months ago'),
  halfYear: commit('09', BO, 200 * DAY, 'Change made half a year ago'),
  year: commit('07', CHO, 370 * DAY, 'Change made a year ago'),
  years: commit('08', BO, 1200 * DAY, 'Change made some years ago'),
  /** The two ages that take the most room in words. */
  almostHour: commit('0a', ANN, 59 * MINUTE, 'fix: measure once (#71)'),
  almostYear: commit(
    '0b',
    CHO,
    340 * DAY,
    'refactor: split the house into its walls',
  ),
  ...PICTURED,
} as const satisfies Record<string, CastCommit>;

export type CastName = keyof typeof CAST;

/** The commit before the shown ones, which only a diff names. */
export const BEFORE = id('99');
