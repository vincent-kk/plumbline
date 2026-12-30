import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import type {
  Circumstance,
  PullGrade,
  PullTrace,
} from '@plumbline/tools/src/pr-trace/types/pullTrace';
import { NOW } from '../world/cast';
import { USUAL } from './rows';
import type { Scene } from './scene';

/** The text of each grade; a new grade without one does not compile. */
const GRADES: Readonly<Record<PullGrade, string>> = {
  confirmed: 'Confirmed',
  unconfirmed: 'Unconfirmed',
  open: 'Open',
  none: 'No pull request',
};

/** The text of each circumstance; a new one without a text does not compile. */
const CIRCUMSTANCES: Readonly<Record<Circumstance, string>> = {
  'looking-up': 'Looking up on GitHub',
  'not-looked-up': 'Pull request not looked up',
  unreachable: 'GitHub unreachable',
  'auth-required': 'Sign In to GitHub…',
  'not-on-remote': 'Not on a remote branch as of the last fetch',
  'remote-undecided': 'Remote not decided',
  'host-undecided': 'plumbline.github.sshHostAliases',
  'unsupported-host': 'plumbline.github.enterpriseHosts',
};

const hover = (
  title: string,
  pull: PullTrace,
  text: string,
  anchor: 'hover' | 'hover-tips' = 'hover',
): Scene => ({
  title: `Pull request in the hover: ${title}`,
  world: { rows: USUAL, pull },
  pose: 'hover',
  expect: { anchor, text, isTidy: true },
});

/** The pull request of a line in every state, and the side bar. */
export const PULL_SCENES: readonly Scene[] = [
  ...(Object.keys(GRADES) as PullGrade[]).map((grade) =>
    hover(grade, GRADE_TRACES[grade], GRADES[grade]),
  ),
  ...(Object.keys(CIRCUMSTANCES) as Circumstance[]).map((circumstance) =>
    hover(
      circumstance,
      CIRCUMSTANCE_TRACES[circumstance],
      CIRCUMSTANCES[circumstance],
    ),
  ),
  hover(
    'no remote on GitHub has the commit',
    { circumstance: 'unsupported-host', isStored: false },
    'No GitHub remote has this commit',
  ),
  hover(
    'a stored answer while GitHub is unreachable',
    { ...GRADE_TRACES.confirmed, circumstance: 'unreachable' },
    'Stored answer',
  ),
  hover(
    "GitHub's limit is reached",
    { ...CIRCUMSTANCE_TRACES.unreachable, limitedUntil: NOW + 600 },
    'GitHub limit reached',
  ),
  hover(
    'the history names another number',
    { ...GRADE_TRACES.confirmed, localNumber: 11 },
    'The history names PR #11',
  ),
  hover(
    'the number of an enclosing merge',
    { ...GRADE_TRACES.unconfirmed, note: 'outer' },
    'Number of an enclosing merge',
    'hover-tips',
  ),
  hover(
    'the merge names another owner',
    { ...GRADE_TRACES.unconfirmed, note: 'guard-refused' },
    'The merge names another repository owner',
    'hover-tips',
  ),
  {
    title: 'Message: no link is known for the line',
    world: { rows: USUAL },
    pose: 'open-pull',
    expect: {
      anchor: 'message',
      text: 'No pull request link is known for this line.',
    },
  },
];
