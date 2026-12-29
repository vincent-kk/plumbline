// filid:contract AC-author-pictures-loading
import { describe, expect, it, vi } from 'vitest';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { createAuthorPictures } from '../lib/createAuthorPictures';
import { authorFigure } from '../lib/draw/authorFigure';
import { framedImage } from '../lib/draw/framedImage';

const id = (at: number) => String(at).padStart(40, '0');
const address = (at: number) => `https://avatars.githubusercontent.com/u/${at}`;
const [ONE, TWO] = ['/one/.git', '/two/.git'].map((gitDir): RepoWorktree => ({
  ...{ root: gitDir.slice(0, -5), gitDir, commonDir: gitDir },
  partialClone: false,
})) as [RepoWorktree, RepoWorktree];
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const PICTURE = framedImage('data:image/png;base64,iVBORw0KGgo=');

/** Pictures whose requests the test answers, over commits whose authors have these numbers. */
const setup = (known: readonly number[] = []) => {
  const addresses = new Map(known.map((at) => [id(at), address(at)]));
  const state = { isWanted: true, seconds: 1000 };
  const answers = new Map<string, (body: Buffer) => void>();
  const asked: string[] = [];
  const signals: AbortSignal[] = [];
  const onLoaded = vi.fn();
  const pictures = createAuthorPictures({
    addressOf: (_wt, commit) => addresses.get(commit),
    hosts: () => [{ host: 'github.com', kind: 'github' }],
    isWanted: () => state.isWanted,
    nowSeconds: () => state.seconds,
    onLoaded,
    request: ({ url }, signal) => {
      asked.push(url.pathname.slice('/u/'.length));
      signals.push(signal);
      return new Promise((resolve) =>
        answers.set(`${url.origin}${url.pathname}`, (body) =>
          resolve({ status: 200, headers: {}, body }),
        ),
      );
    },
  });
  return {
    ...{ addresses, asked, onLoaded, pictures, signals, state },
    show: (...ats: readonly number[]) =>
      pictures.show('editor', ONE, ats.map(id)),
    /** Answers the last request for an address; nothing is no image. */
    answer: async (at: number, body = PNG) => {
      answers.get(address(at))?.(body);
      await new Promise((done) => setTimeout(done, 0));
    },
  };
};
const NOTHING = Buffer.alloc(0);

describe('the pictures of the authors on the screen', () => {
  it('are the figure until they are loaded, of which is told', async () => {
    const { answer, asked, onLoaded, pictures, show } = setup([1]);
    expect(pictures.of(ONE, id(1))).toBe(authorFigure());
    // Who draws it asks for nothing.
    expect(asked).toEqual([]);
    show(1, 1, 2);
    show(1);
    expect(asked).toEqual(['1']);
    expect(pictures.of(ONE, id(1))).toBe(authorFigure());
    expect(onLoaded).not.toHaveBeenCalled();
    await answer(1);
    expect(onLoaded.mock.calls).toEqual([[ONE]]);
    expect(pictures.of(ONE, id(1))).toBe(PICTURE);
    expect(pictures.of(ONE, id(2))).toBe(authorFigure());
    show(1);
    expect(asked).toHaveLength(1);
  });

  it('are asked for once however many views show them, and each worktree is told once', async () => {
    const { addresses, answer, asked, onLoaded, pictures } = setup([1]);
    addresses.set(id(2), address(1)).set(id(3), address(1));
    pictures.show('editor', ONE, [id(1), id(2)]);
    pictures.show('side bar', ONE, [id(1)]);
    pictures.show('graph', TWO, [id(3)]);
    expect(asked).toEqual(['1']);
    await answer(1);
    expect(onLoaded.mock.calls).toEqual([[ONE], [TWO]]);
  });

  it('are loaded as soon as their address is known', () => {
    const { addresses, asked, pictures, show } = setup();
    show(1);
    expect(asked).toEqual([]);
    addresses.set(id(1), address(1));
    pictures.addressesChanged();
    expect(asked).toEqual(['1']);
  });

  it('stay the figure after a failure, which is not repeated at once', async () => {
    const { answer, asked, onLoaded, pictures, show } = setup([1, 2]);
    show(1);
    await answer(1, NOTHING);
    show(2);
    show(1);
    expect(asked).toEqual(['1', '2']);
    expect(onLoaded).not.toHaveBeenCalled();
    expect(pictures.of(ONE, id(1))).toBe(authorFigure());
  });

  it('are asked for again 5 minutes after a failure, once their commit comes into sight again', async () => {
    const { answer, asked, pictures, show, state } = setup([1, 2]);
    show(1);
    await answer(1, NOTHING);
    state.seconds += 299;
    show(2);
    show(1);
    expect(asked).toEqual(['1', '2']);
    state.seconds += 1;
    // It has been in sight all the time.
    show(1);
    pictures.addressesChanged();
    expect(asked).toHaveLength(2);
    show(2);
    show(2, 1);
    expect(asked).toEqual(['1', '2', '1']);
    await answer(1);
    expect(pictures.of(ONE, id(1))).toBe(PICTURE);
    state.seconds += 9999;
    show(2);
    show(1);
    expect(asked).toHaveLength(3);
  });

  it('are asked for again too when the author of a commit that came into sight is known only later', async () => {
    const { addresses, answer, asked, pictures, show, state } = setup([1]);
    show(1);
    await answer(1, NOTHING);
    state.seconds += 300;
    show(1, 2);
    pictures.addressesChanged();
    expect(asked).toHaveLength(1);
    // Another commit of the same author.
    addresses.set(id(2), address(1));
    pictures.addressesChanged();
    expect(asked).toHaveLength(2);
    await answer(1, NOTHING);
    state.seconds += 300;
    pictures.addressesChanged();
    expect(asked).toHaveLength(2);
  });

  it('are asked for again when a view shows the same commit of another worktree', async () => {
    const { answer, asked, pictures, show, state } = setup([1]);
    show(1);
    await answer(1, NOTHING);
    state.seconds += 300;
    pictures.show('editor', TWO, [id(1)]);
    expect(asked).toEqual(['1', '1']);
  });

  it('are told of also where no view says any more that it shows them', async () => {
    const { answer, onLoaded, pictures, show } = setup([1]);
    show(1);
    pictures.show('editor', ONE, []);
    await answer(1);
    expect(onLoaded.mock.calls).toEqual([[ONE]]);
  });

  it('are not asked for again for a commit that left before its author was known', async () => {
    const { addresses, answer, asked, pictures, show, state } = setup([1]);
    show(1);
    await answer(1, NOTHING);
    state.seconds += 300;
    show(1, 2);
    show(1);
    addresses.set(id(2), address(1));
    pictures.addressesChanged();
    expect(asked).toHaveLength(1);
  });

  it('are loaded four at a time, and not once their commit left every view', async () => {
    const { answer, asked, pictures, show } = setup([1, 2, 3, 4, 5, 6, 7, 8]);
    show(1, 2, 3, 4, 5, 6);
    pictures.show('graph', ONE, [id(8)]);
    expect(asked).toHaveLength(4);
    show(6, 7);
    pictures.show('graph', ONE, []);
    await answer(1, NOTHING);
    await answer(2);
    await answer(3);
    expect(asked.slice(4)).toEqual(['6', '7']);
  });

  it('are not loaded while the user wants none, also those that wait', async () => {
    const { answer, asked, pictures, show, state } = setup([1, 2, 3, 4, 5]);
    state.isWanted = false;
    show(1);
    pictures.addressesChanged();
    expect(asked).toEqual([]);
    state.isWanted = true;
    show(1, 2, 3, 4, 5);
    state.isWanted = false;
    await answer(1);
    expect(asked).toHaveLength(4);
    state.isWanted = true;
    show(5);
    expect(asked).toHaveLength(5);
  });

  it('are no more than 500 in a window', async () => {
    const many = Array.from({ length: 501 }, (_, at) => at);
    const { answer, asked, show } = setup(many);
    show(...many);
    for (const at of many) {
      await answer(at);
    }
    expect(asked).toHaveLength(500);
  });

  it('are given up at the end', async () => {
    const { answer, asked, onLoaded, pictures, show, signals } = setup([
      ...[1, 2, 3, 4, 5],
    ]);
    show(1, 2, 3, 4, 5);
    pictures.dispose();
    expect(signals.map(({ aborted }) => aborted)).toEqual([
      ...[true, true, true, true],
    ]);
    await answer(1);
    pictures.addressesChanged();
    expect(onLoaded).not.toHaveBeenCalled();
    expect(asked).toHaveLength(4);
  });
});
