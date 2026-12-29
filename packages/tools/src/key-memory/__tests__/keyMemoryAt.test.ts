// filid:contract AC-key-memory-at
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countingRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { createKeyMemory } from '../lib/memory/createKeyMemory';

const OPTIONS = '-w -M';
const A = Uint8Array.from(Buffer.from('a.txt'));
const B = Uint8Array.from(Buffer.from('b.txt'));

describe('the key at a commit that is not looked at', () => {
  let repository: TestRepository;
  let first: string;
  let second: string;
  let third: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', 'a 1\n');
    repository.write('b.txt', 'b 1\n');
    first = repository.commit('first');
    repository.write('a.txt', 'a 2\n');
    second = repository.commit('second');
    repository.write('a.txt', 'a 3\n');
    third = repository.commit('third');
  });
  afterEach(() => repository.dispose());

  it('is the one that the commit had as HEAD', async () => {
    const wt = repository.worktree();
    const elsewhere = createKeyMemory(countingRunner().runner);
    const asHead = await elsewhere.keyFor(wt, A, second, OPTIONS);
    const memory = createKeyMemory(countingRunner().runner);
    await memory.keyFor(wt, A, third, OPTIONS);
    expect(asHead.ok && asHead.value.commit).toBe(second);
    expect(await memory.keyAt(wt, A, second, OPTIONS)).toEqual(asHead);
  });

  it('leaves the commits and the masks of HEAD as they are', async () => {
    const wt = repository.worktree();
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await memory.keyFor(wt, A, third, OPTIONS);
    await memory.keyFor(wt, B, third, OPTIONS);
    const era = memory.maskEra(wt);
    memory.mask(wt, B, third, era);
    await memory.keyAt(wt, A, first, OPTIONS);
    expect(memory.maskEra(wt)).toBe(era);
    expect(memory.isMasked(wt, B, third)).toBe(true);
    const before = calls.length;
    const again = await memory.keyFor(wt, A, third, OPTIONS);
    expect(again.ok && again.value.commit).toBe(third);
    expect(calls).toHaveLength(before);
  });

  it('waits for a HEAD that moves there meanwhile', async () => {
    const wt = repository.worktree();
    const memory = createKeyMemory(countingRunner().runner);
    await memory.keyFor(wt, A, second, OPTIONS);
    const [, at] = await Promise.all([
      memory.keyFor(wt, B, third, OPTIONS),
      memory.keyAt(wt, A, third, OPTIONS),
    ]);
    expect(at.ok && at.value.commit).toBe(third);
  });
});
