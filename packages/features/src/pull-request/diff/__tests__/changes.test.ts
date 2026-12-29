// filid:contract AC-pr-diff-changes
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readChanges } from '../lib/changes/readChanges';
import { openPullDiff } from '../lib/openPullDiff';
import { pullFixture } from './helpers/pullFixture';

/** A name that git quotes when it prints it for a person. */
const QUOTED = oddName('tab\t"ü".txt');

const FILE = '100644';
const NONE = '000000';
const lines = (text: string) => `${text}\n`.repeat(9);

/** Points a submodule at a commit, which need not exist. */
const submodule = (repository: TestRepository, letter: string) =>
  repository.run([
    'update-index',
    '--add',
    '--cacheinfo',
    `160000,${letter.repeat(40)},sub`,
  ]);

describe('the files of a diff', () => {
  let made: ReturnType<typeof pullFixture>;
  beforeEach(() => (made = pullFixture()));
  afterEach(() => made.dispose());

  /** Commits every kind of change on a branch of the server. */
  const everyKind = () => {
    const { server } = made;
    const at = (name: string) => path.join(server.root, name);
    server.write('old.txt', lines('same'));
    server.write('image.bin', Buffer.from([0, 1]));
    server.write('run.sh', 'run\n');
    server.write('gone.txt', 'gone\n');
    server.write('typed', 'x\n');
    fs.symlinkSync('a.txt', at('link'));
    server.run(['add', '-A']);
    submodule(server, 'a');
    server.run(['commit', '-q', '-m', 'Before']);
    const commit = server.head();
    fs.renameSync(at('old.txt'), at('new.txt'));
    fs.appendFileSync(at('new.txt'), 'more\n');
    server.write('image.bin', Buffer.from([0, 2]));
    server.makeExecutable('run.sh');
    fs.rmSync(at('gone.txt'));
    fs.rmSync(at('typed'));
    fs.symlinkSync('a.txt', at('typed'));
    fs.rmSync(at('link'));
    fs.symlinkSync('run.sh', at('link'));
    server.write(QUOTED, 'tab\n');
    server.run(['add', '-A', '--', '.', ':!sub']);
    submodule(server, 'b');
    server.run(['commit', '-q', '-m', 'After']);
    return made.facts({
      head: server.head(),
      base: { name: 'main', commit },
      files: 8,
      additions: 5,
      deletions: 4,
    });
  };

  const KINDS = [
    {
      status: 'deleted',
      path: 'gone.txt',
      oldMode: FILE,
      newMode: NONE,
      additions: 0,
      deletions: 1,
    },
    { status: 'modified', path: 'image.bin', oldMode: FILE, newMode: FILE },
    {
      status: 'modified',
      path: 'link',
      oldMode: '120000',
      newMode: '120000',
      additions: 1,
      deletions: 1,
    },
    {
      status: 'renamed',
      path: 'new.txt',
      oldPath: 'old.txt',
      oldMode: FILE,
      newMode: FILE,
      additions: 1,
      deletions: 0,
    },
    {
      status: 'modified',
      path: 'run.sh',
      oldMode: FILE,
      newMode: '100755',
      additions: 0,
      deletions: 0,
    },
    {
      status: 'modified',
      path: 'sub',
      oldMode: '160000',
      newMode: '160000',
      additions: 1,
      deletions: 1,
    },
    {
      status: 'added',
      path: QUOTED,
      oldMode: NONE,
      newMode: FILE,
      additions: 1,
      deletions: 0,
    },
    {
      status: 'retyped',
      path: 'typed',
      oldMode: FILE,
      newMode: '120000',
      additions: 1,
      deletions: 1,
    },
  ];

  /** The files with the full ids of what each side has of them. */
  const withIds = () =>
    KINDS.map((file) => ({
      ...file,
      oldId:
        file.status === 'added'
          ? '0'.repeat(40)
          : made.server.text([
              'rev-parse',
              `HEAD~1:${file.oldPath ?? file.path}`,
            ]),
      newId:
        file.status === 'deleted'
          ? '0'.repeat(40)
          : made.server.text(['rev-parse', `HEAD:${file.path}`]),
    }));

  it('are of every kind, each with its modes and lines', async () => {
    const facts = everyKind();
    const { opened } = await made.open([facts]);
    expect(opened.ok && opened.value.files).toEqual(withIds());
    expect(opened).not.toHaveProperty('value.differs');
  });

  it('do not follow the settings of the user, and start no command', async () => {
    const facts = everyKind();
    const { clone } = made;
    const mark = path.join(clone.root, 'started');
    const command = `touch '${mark}'; cat`;
    fs.writeFileSync(path.join(clone.root, 'order'), 'typed\nsub\n');
    fs.writeFileSync(
      path.join(clone.root, '.git/info/attributes'),
      '* diff=mine\n',
    );
    for (const [key, value] of [
      ['diff.renames', 'false'],
      ['diff.external', command],
      ['diff.mine.textconv', command],
      ['diff.orderFile', path.join(clone.root, 'order')],
      ['diff.ignoreSubmodules', 'all'],
      ['diff.submodule', 'log'],
      ['diff.algorithm', 'patience'],
      ['color.ui', 'always'],
    ] as const) {
      clone.run(['config', key, value]);
    }
    const { opened } = await made.open([facts]);
    expect(opened.ok && opened.value.files).toEqual(withIds());
    expect(fs.existsSync(mark)).toBe(false);
  });

  it('keep their own lines when their names are not UTF-8', async () => {
    const listed = await readChanges(
      {
        ...testRunner(),
        run: async () => ({
          ok: true,
          value: Buffer.from(
            [
              ':000000 100644 0000000 1111111 A\0n\xfe\0',
              ':000000 100644 0000000 2222222 A\0n\xff\0',
              '1\t0\tn\xfe\0' + '3\t0\tn\xff\0',
            ].join(''),
            'latin1',
          ),
        }),
      },
      made.pull.wt,
      { base: made.start, head: made.head },
    );
    expect(listed.ok && listed.value.map((file) => file.additions)).toEqual([
      1, 3,
    ]);
  });

  it.each(['files', 'additions', 'deletions'] as const)(
    'are given with both counts when the %s of GitHub differ',
    async (key) => {
      const github = { files: 2, additions: 3, deletions: 1, [key]: 9 };
      const { opened } = await made.open([made.facts(github)]);
      expect(opened).toMatchObject({
        ok: true,
        value: {
          files: [{ path: 'a.txt' }, { path: 'n.txt' }],
          differs: {
            here: { files: 2, additions: 3, deletions: 1 },
            github,
          },
        },
      });
    },
  );

  it('counts lines as GitHub does, whatever algorithm the user or a driver names', async () => {
    const { server, clone } = made;
    server.run(['checkout', '-q', 'work']);
    // Myers and patience differ here: only patience holds on to the unique line.
    server.write('p.txt', 'u\na\na\na\nb\nb\n');
    const commit = server.commit('Before');
    server.write('p.txt', 'a\na\na\nb\nb\nu\n');
    const head = server.commit('After');
    const base = { name: 'work', commit };
    const facts = made.facts({ base, head, files: 1, additions: 1 });
    const patience = server.text([
      ...['diff', '--numstat', '--diff-algorithm=patience', commit, head],
    ]);
    expect(patience).not.toMatch(/^1\t1\t/);
    clone.run(['config', 'diff.algorithm', 'patience']);
    const { opened } = await made.open([facts]);
    expect(opened).toMatchObject({ ok: true });
    expect(opened).not.toHaveProperty('value.differs');
  });

  it('of a merged pull request brings the base commit when the merge tells none', async () => {
    const { server, head, main } = made;
    server.run(['update-ref', 'refs/heads/landed', head]);
    const facts = made.facts({
      state: 'merged',
      merge: head,
      base: { name: 'main', commit: main },
    });
    const { opened, fetches } = await made.open([facts]);
    expect(opened).toMatchObject({ ok: true, value: { base: made.start } });
    expect(fetches).toEqual([
      ['origin', head, head],
      ['origin', main],
    ]);
  });

  it('is of the whole repository when it is asked for in a folder', async () => {
    const { clone, facts, pull } = made;
    const folder = path.join(clone.root, 'in');
    fs.mkdirSync(folder);
    clone.run(['config', 'diff.relative', 'true']);
    const opened = await openPullDiff(
      testRunner(),
      () => Promise.resolve({ ok: true, value: facts() }),
      { ...pull, wt: { root: folder } },
      () => undefined,
    );
    const files = opened.ok ? opened.value.files.map((one) => one.path) : [];
    expect(files).toEqual(['a.txt', 'n.txt']);
  });
});
