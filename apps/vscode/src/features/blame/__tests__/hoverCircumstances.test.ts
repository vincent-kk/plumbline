// filid:contract AC-blame-view-hover-circumstances
import { describe, expect, it } from 'vitest';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import { pullLines } from '../lib/hover/card/pullLines';
import { soonLookedUp } from '../lib/pulls/soonLookedUp';
import type { HoverCommit } from '../types/hoverCard';
import { commitOf, decoded, frameOf, NOW, seen } from './helpers/hoverValues';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

const rows = (trace: PullTrace, more: Partial<HoverCommit> = {}) =>
  pullLines(commitOf({ trace, ...more }), frameOf(), false);

describe('why the hover has no better answer', () => {
  it.each([
    ['looking-up', '(loading) Looking up on GitHub'],
    ['unreachable', '(debug-disconnect) GitHub unreachable (refresh)'],
    [
      'auth-required',
      '(key) Sign-in needed · github.com Sign In to GitHub… (refresh)',
    ],
    [
      'not-on-remote',
      '(repo-push) Not on a remote branch as of the last fetch (refresh)',
    ],
    ['remote-undecided', '(question) Remote not decided'],
    [
      'host-undecided',
      '(question) GitHub host not known · work_1 · set plumbline.github.sshHostAliases',
    ],
    [
      'unsupported-host',
      '(globe) Not a known GitHub host · gitlab.com · set plumbline.github.enterpriseHosts',
    ],
  ] as const)('is told for %s', (circumstance, text) => {
    expect(rows(CIRCUMSTANCE_TRACES[circumstance]).map(seen)).toEqual([text]);
  });

  it('names no setting to a commit that no remote on GitHub has', () => {
    const { host, ...nowhere } = CIRCUMSTANCE_TRACES['unsupported-host'];
    expect(host).toBeDefined();
    expect(rows(nowhere).map(seen)).toEqual([
      '(globe) No GitHub remote has this commit',
    ]);
  });

  it('is told below the pull request that the line can be older, at the end of a clone', () => {
    const end = { isCloneEnd: true };
    const told =
      '(info) This clone ends at this commit, so the line can be older';
    expect(rows(GRADE_TRACES.confirmed, end).map(seen)).toEqual([
      '(git-merge) PR #12 Confirmed',
      told,
    ]);
    expect(rows(CIRCUMSTANCE_TRACES.unreachable, end).map(seen)).toEqual([
      told,
      '(debug-disconnect) GitHub unreachable (refresh)',
    ]);
    const unasked = commitOf(end);
    expect(pullLines(unasked, frameOf(), false).map(seen)).toEqual([told]);
  });

  it('turns the icon of a lookup that runs, in a box that stands still', () => {
    expect(rows(CIRCUMSTANCE_TRACES['looking-up'])[0]).toContain(
      '<span class="codicon codicon-still"><span class="codicon codicon-loading codicon-modifier-spin"></span><img ',
    );
  });

  it('offers the sign-in, and tells which one has no access', () => {
    const [row = ''] = rows(CIRCUMSTANCE_TRACES['auth-required'], {
      authSource: 'gh',
    });
    expect(seen(row)).toBe(
      '(key) No access with the sign-in of the GitHub CLI · github.com Sign In to GitHub… (refresh)',
    );
    expect(row).toContain(
      '[Sign In to GitHub…](command:sign-in "Sign In to GitHub…")',
    );
  });

  it('marks an answer that was stored, and tells when a limit ends', () => {
    const stored: PullTrace = {
      ...GRADE_TRACES.confirmed,
      circumstance: 'unreachable',
    };
    expect(rows(stored).map(seen)).toEqual([
      '(git-merge) PR #12 Confirmed',
      '(debug-disconnect) GitHub unreachable · Stored answer',
    ]);
    const elsewhere = { ...stored, circumstance: 'not-on-remote' as const };
    expect(rows(elsewhere).map(seen)[1]).not.toContain('Stored');
    const limited = { ...CIRCUMSTANCE_TRACES.unreachable, limitedUntil: NOW };
    expect(rows(limited).map(seen)).toEqual([
      expect.stringMatching(
        /^\(watch\) GitHub limit reached · until 12:00\sPM$/,
      ),
    ]);
  });

  it('keeps the name of a host inert, and cuts nothing else for a long one', () => {
    const host = `<b>$(zap)</b>"${'x'.repeat(80)}`;
    const [row = ''] = rows({ ...CIRCUMSTANCE_TRACES['host-undecided'], host });
    expect(row).not.toContain('<b>');
    expect(seen(row)).toMatch(/… · set plumbline\.github\.sshHostAliases$/);
    expect(decoded(row)).toContain(`"${'x'.repeat(80)}`);
  });

  it('asks for the lookup of the line it is on', () => {
    const args = encodeURIComponent(JSON.stringify([commitOf().target]));
    expect(rows(CIRCUMSTANCE_TRACES.unreachable)[0]).toContain(
      `](command:look-up?${args} "Look Up Pull Request")`,
    );
  });

  it('is that it is looked up, for a commit that is asked about in a moment', () => {
    const { unreachable, 'not-looked-up': unasked } = CIRCUMSTANCE_TRACES;
    const soon = { circumstance: 'looking-up' };
    expect(soonLookedUp(undefined)).toEqual({ isStored: false, ...soon });
    expect(soonLookedUp(unasked)).toEqual({ ...unasked, ...soon });
    const known = { ...unasked, grade: 'unconfirmed', number: 7 } as const;
    for (const trace of [unreachable, GRADE_TRACES.none, known]) {
      expect(soonLookedUp(trace)).toBe(trace);
    }
  });

  it('is nothing while nobody asked', () => {
    expect(pullLines(commitOf(), frameOf(), false)).toEqual([]);
  });
});
