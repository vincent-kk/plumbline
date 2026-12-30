// filid:contract AC-pull-words-circumstances
import { describe, expect, it } from 'vitest';
import type { Circumstance } from '@plumbline/tools/pr-trace';
import { circumstanceRow } from '../lib/circumstanceRow';
import { CIRCUMSTANCE_TRACES } from './helpers/pullTraces';

describe('the row of a circumstance', () => {
  it.each<[Circumstance, string, string, string?]>([
    ['looking-up', 'loading~spin', 'Looking up on GitHub'],
    ['unreachable', 'debug-disconnect', 'GitHub unreachable'],
    ['auth-required', 'key', 'Sign-in needed', 'github.com'],
    [
      'not-on-remote',
      'repo-push',
      'Not on a remote branch as of the last fetch',
    ],
    ['remote-undecided', 'question', 'Remote not decided'],
    [
      'host-undecided',
      'question',
      'GitHub host not known',
      'work_1 · set plumbline.github.sshHostAliases',
    ],
    [
      'unsupported-host',
      'globe',
      'Not a known GitHub host',
      'gitlab.com · set plumbline.github.enterpriseHosts',
    ],
  ])('shows the circumstance %s', (circumstance, icon, text, detail) => {
    expect(
      circumstanceRow(CIRCUMSTANCE_TRACES[circumstance], circumstance),
    ).toEqual({ icon, text, ...(detail && { detail }) });
  });

  it('names no setting to a commit that no remote on GitHub has', () => {
    const nowhere = {
      circumstance: 'unsupported-host',
      isStored: false,
    } as const;
    expect(circumstanceRow(nowhere, nowhere.circumstance)).toEqual({
      icon: 'globe',
      text: 'No GitHub remote has this commit',
    });
  });

  it('tells when a limit ends', () => {
    const limited = {
      ...CIRCUMSTANCE_TRACES.unreachable,
      limitedUntil: Date.UTC(2026, 11, 22, 15, 5) / 1000,
    };
    expect(circumstanceRow(limited, 'unreachable', 'UTC')).toMatchObject({
      text: 'GitHub limit reached',
      detail: expect.stringMatching(/^until 3:05\sPM$/),
    });
  });
});
