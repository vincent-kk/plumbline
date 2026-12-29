// filid:contract AC-pr-review-drafts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDrafts } from '../lib/unsent/createDrafts';
import { createUnsent } from '../lib/unsent/createUnsent';
import type { UnsentDraft, UnsentFiles, UnsentOwner } from '../types/unsent';
import { memoryFiles } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const OWNER: UnsentOwner = {
  ...{ host: 'github.com', owner: 'up', repo: 'r', number: 7, login: 'me' },
};
const said = (body: string): UnsentDraft => ({ verdict: 'comment', body });

describe('a text in the form of a review', () => {
  let files: ReturnType<typeof memoryFiles>;
  /** What each write waits for; it is refused when that is. */
  let disk: { write: () => Promise<void> };
  beforeEach(() => {
    files = memoryFiles();
    disk = { write: async () => undefined };
  });
  /** A window over the one disk, with the texts of others that it told the user of. */
  const openWindow = () => {
    const slow: UnsentFiles = {
      ...files,
      append: async (...all) => {
        await disk.write();
        await files.append(...all);
      },
    };
    const replaced: string[] = [];
    const late = vi.fn();
    const drafts = createDrafts(createUnsent(slow), late, (body) =>
      replaced.push(body),
    );
    return { drafts, late, replaced };
  };
  const onDisk = () =>
    (files.kept.get(JSON.stringify(OWNER)) ?? []).map(
      (one) => (one as UnsentDraft).body,
    );
  const refuse = async () => {
    throw new Error('ENOSPC');
  };

  it('stays while the disk refuses it, whatever is written meanwhile, and is on the disk once that works', async () => {
    const { drafts, replaced } = openWindow();
    drafts.say(OWNER, said('One'));
    await drafts.flush();
    disk.write = refuse;
    for (const body of ['Two', 'Three', 'Four']) {
      drafts.say(OWNER, said(body));
      await expect(drafts.flush()).rejects.toThrow('ENOSPC');
      expect(drafts.of(OWNER)?.body).toBe(body);
    }
    expect(onDisk()).toEqual(['One']);
    disk.write = async () => undefined;
    await drafts.flush();
    expect(onDisk()).toEqual(['One', 'Four']);
    expect(drafts.of(OWNER)?.body).toBe('Four');
    // The one that was on the disk all the time is of this window.
    expect(replaced).toEqual([]);
  });

  it('is on the disk before a window that closes is told that all was written', async () => {
    const { drafts } = openWindow();
    const { promise, resolve } = Promise.withResolvers<void>();
    disk.write = () => promise;
    drafts.say(OWNER, said('One'));
    let isOver = false;
    const closing = drafts.flush().then(() => (isOver = true));
    await new Promise(setImmediate);
    expect([isOver, onDisk(), drafts.of(OWNER)?.body]).toEqual([
      ...[false, [], 'One'],
    ]);
    resolve();
    await closing;
    expect(onDisk()).toEqual(['One']);
    expect(drafts.of(OWNER)?.body).toBe('One');
  });

  it('is written also when it was typed while the one before was on its way', async () => {
    const { drafts, replaced } = openWindow();
    const { promise, resolve } = Promise.withResolvers<void>();
    disk.write = () => promise;
    drafts.say(OWNER, said('One'));
    const first = drafts.flush();
    await new Promise(setImmediate);
    drafts.say(OWNER, said('One more'));
    resolve();
    await first;
    expect(drafts.of(OWNER)?.body).toBe('One more');
    await drafts.flush();
    expect(onDisk()).toEqual(['One', 'One more']);
    expect(replaced).toEqual([]);
  });

  it('takes the place of that of another window only after the user was told of it, each time', async () => {
    const [one, other] = [openWindow(), openWindow()];
    one.drafts.say(OWNER, said('Mine'));
    await one.drafts.flush();
    other.drafts.say(OWNER, said('Theirs'));
    await other.drafts.flush();
    expect(other.replaced).toEqual(['Mine']);
    // Nothing of the first text is held any more by then.
    one.drafts.say(OWNER, said('Mine again'));
    disk.write = refuse;
    await expect(one.drafts.flush()).rejects.toThrow();
    expect([one.replaced, one.drafts.of(OWNER)?.body]).toEqual([
      ...[['Theirs'], 'Mine again'],
    ]);
    disk.write = async () => undefined;
    await one.drafts.flush();
    // It was told of already.
    expect(one.replaced).toEqual(['Theirs']);
    expect(onDisk()).toEqual(['Mine', 'Theirs', 'Mine again']);
  });

  it('is told of when another window writes over it at the very same moment, once', async () => {
    const [one, other] = [openWindow(), openWindow()];
    one.drafts.say(OWNER, said('Mine'));
    other.drafts.say(OWNER, said('Theirs'));
    await Promise.all([one.drafts.flush(), other.drafts.flush()]);
    const [first, last] = onDisk();
    const [under, over] = first === 'Mine' ? [one, other] : [other, one];
    expect([last, under.replaced, over.replaced]).toEqual([
      ...[first === 'Mine' ? 'Theirs' : 'Mine', [], [first]],
    ]);
  });

  it('is not told of when another one took its place before the window read', async () => {
    const before = openWindow();
    for (const body of ['Old', 'Now']) {
      before.drafts.say(OWNER, said(body));
      await before.drafts.flush();
    }
    const unsent = createUnsent(files);
    await unsent.read(OWNER);
    const replaced: string[] = [];
    const drafts = createDrafts(unsent, vi.fn(), (body) => replaced.push(body));
    // The same as the old one, so that the old ones before it would be looked through.
    drafts.say(OWNER, said('Mine'));
    await drafts.flush();
    expect(replaced).toEqual([]);
  });
});
