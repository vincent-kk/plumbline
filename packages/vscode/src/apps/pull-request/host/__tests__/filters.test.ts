// filid:contract AC-pr-review-filters
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewDependencies } from '../types/reviewDependencies';
import { reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const hide = (isOn: boolean, name = 'Hide docs') =>
  ({ kind: 'hide', name, isOn }) as const;

describe('the filters', () => {
  afterEach(() => vi.restoreAllMocks());

  it('hide files, say how many, and stay on for the next pull request', async () => {
    const { files, press, read, told } = reviewSetup();
    await read();
    await press(hide(true));
    expect(files()).toEqual(['a.txt', 'docs/b.md (hidden)']);
    const filters = [{ name: 'Hide docs', isOn: true, hidden: 1 }];
    expect(told('files')?.filters).toEqual(filters);
    await press({ kind: 'back' });
    await press({ kind: 'start', number: 1 });
    expect(files()).toEqual(['a.txt', 'docs/b.md (hidden)']);
    await press(hide(false));
    expect(files()).toEqual(['a.txt', 'docs/b.md']);
  });

  it('are those of the settings, by their names', async () => {
    const { asked, files, press, read, reviewer, state, told } = reviewSetup();
    await read();
    asked.length = 0;
    await press(hide(true, 'forged'));
    expect(asked).toEqual([]);
    state.filters = [{ name: 'Mine', exclude: ['*.md'] }];
    await reviewer.filtersChanged();
    expect(told('files')?.filters).toEqual([{ name: 'Mine', isOn: false }]);
    await press(hide(true, 'Mine'));
    expect(files()[1]).toBe('docs/b.md (hidden)');
  });

  it('are said to be applied until git has judged, and the files stay till then', async () => {
    const answers: (() => void)[] = [];
    const signals: AbortSignal[] = [];
    let isHeld = false;
    const { files, press, read, told } = reviewSetup({
      visibleFiles: async (_wt, { files: all }, _rules, signal) => {
        if (isHeld) {
          signals.push(signal);
          await new Promise<void>((done) => answers.push(done));
        }
        return { ok: true, value: all.slice(0, 1) };
      },
    });
    await read();
    isHeld = true;
    const pressed = press(hide(true));
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    const applying = { name: 'Hide docs', isApplying: true };
    expect(told('files')?.filters).toEqual([{ ...applying, isOn: true }]);
    expect(files()).toEqual(['a.txt', 'docs/b.md']);
    answers[0]?.();
    await pressed;
    expect(files()).toEqual(['a.txt', 'docs/b.md (hidden)']);
    // A second press ends the judgement of the first.
    const off = press(hide(false));
    const on = press(hide(true));
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    const last = press(hide(false));
    expect(signals[1]?.aborted).toBe(true);
    answers[1]?.();
    await Promise.all([off, on, last]);
    expect(files()).toEqual(['a.txt', 'docs/b.md']);
  });

  it('that are on have judged the files before these are shown', async () => {
    let answer: (() => void) | undefined;
    let isHeld = false;
    const { page, press, read, told } = reviewSetup({
      visibleFiles: async (_wt, { files }) => {
        await (isHeld && new Promise<void>((done) => (answer = done)));
        return { ok: true, value: files.slice(0, 1) };
      },
    });
    await read();
    await press(hide(true));
    await press({ kind: 'back' });
    isHeld = true;
    page.posted.length = 0;
    void press({ kind: 'start', number: 1 });
    await vi.waitFor(() => expect(answer).toBeDefined());
    expect(told('pull')?.pull.about.number).toBe(1);
    expect(told('files')).toBeUndefined();
    answer?.();
    await vi.waitFor(() => expect(told('files')?.hidden).toEqual([1]));
  });

  it('are judged apart: each says that it cannot be used, and the others still hide', async () => {
    const visibleFiles: ReviewDependencies['visibleFiles'] = async (
      _wt,
      { files },
      rules,
    ) =>
      rules.includes('../x')
        ? { ok: false, error: { kind: 'rule-refused' } }
        : { ok: true, value: files.slice(0, 1) };
    const { files, press, read, state, told } = reviewSetup({ visibleFiles });
    state.filters = [
      { name: 'Wrong', exclude: ['../x'] },
      { name: 'Hide docs', exclude: ['*.md'] },
    ];
    await read();
    await Promise.all([press(hide(true, 'Wrong')), press(hide(true))]);
    expect(told('files')?.filters).toEqual([
      {
        ...{ name: 'Wrong', isOn: true },
        told: 'not used · A rule is not a path inside the repository',
      },
      { name: 'Hide docs', isOn: true, hidden: 1 },
    ]);
    expect(files()).toEqual(['a.txt', 'docs/b.md (hidden)']);
  });

  it('say of how many files the comments could not be judged', async () => {
    const { press, read, state, told } = reviewSetup({
      comments: {
        judge: () => Promise.reject(new Error('not used here')),
        judgeAll: async (_wt, _span, files) =>
          files.map((_, at) => ({
            ...{ kind: 'not-judged', why: at === 0 ? 'syntax' : 'language' },
          })),
        withoutComments: () => Promise.reject(new Error('not used here')),
      },
    });
    state.filters = [{ name: 'Words', exclude: [], hideCommentOnly: true }];
    await read();
    await press(hide(true, 'Words'));
    expect(told('files')?.filters).toEqual([
      {
        ...{ name: 'Words', isOn: true, hidden: 0 },
        told: 'Comments of 1 file not judged, so it is shown',
      },
    ]);
  });
});
