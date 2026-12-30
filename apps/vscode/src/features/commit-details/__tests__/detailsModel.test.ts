// filid:contract AC-commit-details-model
import { describe, expect, it } from 'vitest';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import type { Circumstance, PullTrace } from '@plumbline/tools/pr-trace';
import type { PullGrade } from '@plumbline/tools/src/pr-trace/types/pullTrace';
import { detailsModel } from '../lib/model/detailsModel';
import type { DetailsFacts } from '../types/detailsFacts';
import { COMMIT, factsOf, fileOf, NOW } from './helpers/facts';

const model = (more: Partial<DetailsFacts> = {}) =>
  detailsModel(factsOf(more), NOW, 'UTC');
const { confirmed } = GRADE_TRACES;
const textOf = (parts: readonly { text: string }[]) =>
  parts.map(({ text }) => text).join('');

describe('what Commit Details tells of a commit', () => {
  it('is who and when, and the picture only where one is wanted', () => {
    expect(model()).toMatchObject({
      key: COMMIT,
      author: 'Ann Example',
      when: '3 days ago (Dec 19, 2026)',
      picture: expect.stringMatching(/^data:image/),
      isOnGithub: false,
      pulls: [],
      notes: [],
    });
    // It is drawn as it is given.
    expect(model({ picture: 'data:x' }).picture).toBe('data:x');
    const { picture, ...unpictured } = factsOf();
    expect(picture).toBeDefined();
    expect(detailsModel(unpictured, NOW)).not.toHaveProperty('picture');
    const info = { ...factsOf().info, authorTime: 1e13 };
    expect(model({ info }).when).toBe('just now');
  });

  it('has the icon of the state of each pull request, else of the grade', () => {
    const url = `${confirmed.repositoryUrl}/pull/8`;
    const closed = { number: 8, url, state: 'closed' } as const;
    const icons = (trace: PullTrace) =>
      model({ trace }).pulls.map(({ icon }) => icon);
    expect(icons({ ...confirmed, pulls: [closed] })).toEqual([
      'git-pull-request-closed',
    ]);
    const { unconfirmed } = GRADE_TRACES;
    expect(icons({ ...unconfirmed, pulls: undefined })).toEqual(['git-merge']);
  });

  it('has the message below the title by lines, with its paragraphs', () => {
    const { body } = model({ message: 'Title\n\nOne\ntwo\n\n\nThree\n' });
    expect(
      body.map(({ parts, startsParagraph }) => [
        textOf(parts),
        startsParagraph,
      ]),
    ).toEqual([
      ['One', false],
      ['two', false],
      ['Three', true],
    ]);
    const long = model({ message: `T\n\n${'word '.repeat(3000)}` });
    expect(textOf(long.body[0]?.parts ?? [])).toMatch(/…$/);
  });

  it('names each commit of the message once, in its order', () => {
    const [one, two] = ['a'.repeat(40), 'c'.repeat(40)];
    const commits = new Map([
      ['aaaaaaa', one],
      ['ccccccc', two],
    ]);
    const message = 'T\n\nSince ccccccc and aaaaaaa, not ccccccc';
    expect(model({ message, commits }).named).toEqual([two, one]);
  });

  it('counts the files by kind, or tells only their number', () => {
    const files = (['added', 'modified', 'retyped', 'renamed'] as const).map(
      fileOf,
    );
    expect(model({ files: { files, total: 4 } }).files).toEqual({
      byKind: { A: 1, M: 2, R: 1, D: 0 },
    });
    expect(model({ files: { files, total: 5 } }).files).toEqual({ total: 5 });
    expect(model({ files: { files: [], total: 0 } }).files).toBeUndefined();
    const cut = { files, total: 4, parentIsMissing: true as const };
    expect(model({ files: cut }).files).toMatchObject({
      note: { text: expect.stringMatching(/^This clone has no history/) },
    });
  });

  it.each<[PullGrade, string[], boolean]>([
    ['confirmed', ['PR #12', 'Confirmed'], false],
    ['unconfirmed', ['PR #12', 'Unconfirmed'], true],
    ['open', ['PR #12', 'Open'], true],
  ])('tells of a number that is %s', (grade, [name, tail], canLookUp) => {
    const said = model({ trace: GRADE_TRACES[grade] });
    expect(said.pulls).toMatchObject([{ name, tail }]);
    expect(said).toMatchObject({ canLookUp, brought: { number: 12 } });
  });

  it('puts the pull request that brought the commit first', () => {
    const url = confirmed.url ?? '';
    const pulls = [12, 9].map((number) => ({ number, url }));
    const said = model({ trace: { ...confirmed, pulls } });
    expect(said.brought?.number).toBe(12);
    expect(said.pulls.map(({ number }) => number)).toEqual([12, 9]);
  });

  it('says that there is none, and what the history names', () => {
    const trace = { ...GRADE_TRACES.none, localNumber: 7 };
    expect(model({ trace }).notes.map(({ text }) => text)).toEqual([
      'No pull request',
      'The history names PR #7',
    ]);
  });

  it('says that the line can be older where a shallow clone ends, and names none beside the author', () => {
    const { subject } = factsOf();
    const at = (isCloneEnd: boolean) =>
      model({ trace: confirmed, subject: { ...subject, isCloneEnd } });
    const said = at(true);
    expect(said.pulls).toMatchObject([{ number: 12 }]);
    expect(said).not.toHaveProperty('brought');
    expect(said.doubt?.text).toBe(
      'This clone ends at this commit, so the line can be older',
    );
    expect(at(false)).toMatchObject({ brought: { number: 12 } });
    expect(at(false)).not.toHaveProperty('doubt');
  });

  it.each<[Circumstance, boolean, boolean]>([
    ['looking-up', false, false],
    ['auth-required', true, true],
    ['unreachable', false, true],
    ['host-undecided', false, false],
  ])('offers for %s what may help', (circumstance, canSignIn, canLookUp) => {
    const said = model({ trace: CIRCUMSTANCE_TRACES[circumstance] });
    expect(said).toMatchObject({ canSignIn, canLookUp });
    expect(said.circumstance?.isWaiting).toBe(circumstance === 'looking-up');
  });

  it('tells which sign-in has no access, and that an answer is a stored one', () => {
    const told = (trace: PullTrace) =>
      model({ trace, authSource: 'gh' }).circumstance;
    expect(told(CIRCUMSTANCE_TRACES['auth-required'])).toMatchObject({
      text: 'No access with the sign-in of the GitHub CLI',
      detail: 'github.com',
    });
    expect(told({ ...confirmed, circumstance: 'unreachable' })?.detail).toBe(
      'Stored answer',
    );
  });
});
