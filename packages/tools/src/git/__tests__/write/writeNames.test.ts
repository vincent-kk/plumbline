// filid:contract AC-git-write-names
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '#tools/__tests__/helpers/oddName';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteCall } from '../../types/writeCall';
import { isRefName } from '../../lib/write/invocation/isRefName';

/** Names that read as something else, each beside a tag of the same name. */
const NAMES = ['-d', '--force', '한글', oddName(`a'b"c`), '$(x)', 'x', 'a/-b'];

describe('a write that names something', () => {
  let repository: TestRepository;
  let one: string;
  let two: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('x', '1');
    one = repository.commit('One');
    repository.write('x', '2');
    two = repository.commit('Two');
    repository.write('x', '3');
    repository.commit('Three');
  });
  afterEach(() => repository.dispose());

  const { write } = testWriter();
  const at = (ref: string) =>
    repository.text(['rev-parse', '-q', '--verify', `${ref}^{commit}`], {
      allowFail: true,
    });
  const run = async (call: WriteCall) => {
    const end = await write(repository, call);
    return end.kind === 'exited' ? end.exitCode : end.kind;
  };

  it.each(NAMES)(
    'means the branch or the tag %s and nothing else',
    async (name) => {
      const [branch, tag] = [`refs/heads/${name}`, `refs/tags/${name}`];
      repository.run(['update-ref', branch, one]);
      repository.run(['update-ref', tag, two]);
      expect(await run({ form: 'switch', name })).toBe(0);
      expect(repository.text(['symbolic-ref', 'HEAD'])).toBe(branch);
      expect(repository.head()).toBe(one);
      await run({ form: 'switch', name: 'main' });
      expect(await run({ form: 'branch-rename', name, newName: 'new' })).toBe(
        0,
      );
      expect([at('refs/heads/new'), at(branch), at(tag)]).toEqual([
        one,
        '',
        two,
      ]);
      repository.run(['update-ref', branch, one]);
      expect(await run({ form: 'branch-delete', name, force: true })).toBe(0);
      expect([at(branch), at(tag)]).toEqual(['', two]);
      expect(await run({ form: 'tag-delete', name })).toBe(0);
      expect(at(tag)).toBe('');
      expect(repository.text(['status', '--porcelain'])).toBe('');
    },
  );

  it.each(NAMES.filter((name) => !name.startsWith('-')))(
    'makes the branch and the tag %s',
    async (newName) => {
      await run({ form: 'branch-create', newName, id: one });
      await run({ form: 'tag-create', newName, id: two, message: '-m' });
      expect(at(`refs/heads/${newName}`)).toBe(one);
      expect(at(`refs/tags/${newName}`)).toBe(two);
    },
  );

  it('does not restore a file, or make a branch, where no branch has the name', async () => {
    repository.write('x', 'edited');
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/x', one]);
    expect(await run({ form: 'switch', name: 'x' })).toBe(128);
    expect(repository.text(['status', '--porcelain'])).toBe('M x');
    expect(at('refs/heads/x')).toBe('');
  });
});

it('knows the names git takes', () => {
  const repository = TestRepository.create();
  const parts = ['a', '한글', '-', '.', '..', '@', '{', '@{', ' ', '~', '^'];
  const more = [
    ':',
    '?',
    '*',
    '[',
    '\\',
    '/',
    '//',
    '.lock',
    '\t',
    '\x7f',
    '$',
  ];
  const all = [...parts, ...more];
  const names = [
    ...all,
    ...all.flatMap((one) => all.map((other) => one + other)),
    ...all.flatMap((one) => [`a${one}`, `${one}a`, `a${one}a`, `a/${one}/a`]),
  ];
  const wrong = [...new Set(names)].filter((name) => {
    const told = repository.run(['check-ref-format', `refs/heads/${name}`], {
      allowFail: true,
    });
    return (told.code === 0) !== isRefName(name);
  });
  expect(wrong).toEqual([]);
  repository.dispose();
}, 180_000);
