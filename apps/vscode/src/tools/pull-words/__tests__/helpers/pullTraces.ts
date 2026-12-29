// Made-up answers of the tracer, one per grade and circumstance, so that anything that
// draws a pull request can be tried in every state without git or GitHub.
import type { Circumstance, PullTrace } from '@plumbline/core/tools/pr-trace';
import type { PullGrade } from '@plumbline/core/src/tools/pr-trace/types/pullTrace';

const HOST = 'github.com';
const REPOSITORY = 'https://github.com/o/r';
const URL = `${REPOSITORY}/pull/12`;

/** A trace of each grade. */
export const GRADE_TRACES: Readonly<Record<PullGrade, PullTrace>> = {
  confirmed: {
    grade: 'confirmed',
    number: 12,
    url: URL,
    isStored: true,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  unconfirmed: {
    grade: 'unconfirmed',
    number: 12,
    url: URL,
    isStored: false,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  open: {
    grade: 'open',
    number: 12,
    url: URL,
    isStored: false,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  none: {
    grade: 'none',
    isStored: true,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
};

/** A trace of each circumstance, without an answer. */
export const CIRCUMSTANCE_TRACES: Readonly<Record<Circumstance, PullTrace>> = {
  'looking-up': {
    circumstance: 'looking-up',
    isStored: false,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  'not-looked-up': {
    circumstance: 'not-looked-up',
    isStored: false,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  unreachable: {
    circumstance: 'unreachable',
    isStored: false,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  'auth-required': {
    circumstance: 'auth-required',
    isStored: false,
    repositoryUrl: REPOSITORY,
    host: HOST,
  },
  'not-on-remote': { circumstance: 'not-on-remote', isStored: false },
  'remote-undecided': { circumstance: 'remote-undecided', isStored: false },
  'host-undecided': {
    circumstance: 'host-undecided',
    isStored: false,
    host: 'work_1',
  },
  'unsupported-host': {
    circumstance: 'unsupported-host',
    isStored: false,
    host: 'gitlab.com',
  },
};
