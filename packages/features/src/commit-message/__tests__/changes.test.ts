// filid:contract AC-commit-message-changes
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { messageSetup } from './helpers/messageSetup';

describe('the changes of the next commit', () => {
  let made: ReturnType<typeof messageSetup>;
  beforeEach(() => (made = messageSetup()));
  afterEach(() => made.repository.dispose());

  it('are what is staged, and nothing else', async () => {
    const { changes, files, repository, write } = made;
    repository.write('a.txt', '1\n2\n');
    repository.commit('Begin');
    repository.write('a.txt', '1\n3\n');
    repository.run(['add', 'a.txt']);
    repository.write('a.txt', '1\n3\nlater\n');
    repository.write('new.txt', 'new\n');
    await write();
    expect(files()).toEqual(['modified a.txt +1 -1']);
    expect(changes()).toEqual({
      'a.txt': ['@@ -1,2 +1,2 @@', ' 1', '-2', '+3'],
    });
  });

  it.each([true, false])(
    'are the lines alone that were edited where the disk has other line ends: staged %s',
    async (isStaged) => {
      const { changes, files, repository, write } = made;
      // As Git for Windows proposes it.
      repository.run(['config', 'core.autocrlf', 'true']);
      repository.write('a.txt', '1\r\n2\r\n3\r\n');
      repository.commit('Begin');
      repository.write('a.txt', '1\r\ntwo\r\n3\r\n');
      if (isStaged) {
        repository.run(['add', 'a.txt']);
      }
      await write();
      expect(files()).toEqual(['modified a.txt +1 -1']);
      expect(changes()).toEqual({
        'a.txt': ['@@ -1,3 +1,3 @@', ' 1', '-2', '+two', ' 3'],
      });
    },
  );

  it('are everything when nothing is staged, and the index stays as it is', async () => {
    const { changes, files, repository, write } = made;
    repository.write('a.txt', '1\n');
    repository.write('gone.txt', 'x\n');
    repository.commit('Begin');
    repository.write('a.txt', '2\n');
    fs.rmSync(path.join(repository.root, 'gone.txt'));
    repository.write('dir/new.txt', 'one\ntwo');
    repository.write('empty', '');
    const index = path.join(repository.root, '.git/index');
    const before = fs.readFileSync(index);
    await write();
    expect(files()).toEqual([
      ...['modified a.txt +1 -1', 'deleted gone.txt +0 -1'],
      ...['added dir/new.txt +2 -0', 'added empty +0 -0'],
    ]);
    expect(changes()['dir/new.txt']).toEqual([
      ...['@@ -0,0 +1,2 @@', '+one', '+two'],
    ]);
    expect(fs.readFileSync(index)).toEqual(before);
  });

  it.each([true, false])(
    'are there before the first commit: %s',
    async (isStaged) => {
      const { asked, changes, part, repository, write } = made;
      repository.write('a.txt', 'one\n');
      if (isStaged) {
        repository.run(['add', '-A']);
      }
      expect(await write()).toMatchObject({ ok: true });
      expect(changes()).toEqual({
        'a.txt': ['@@ -0,0 +1 @@', '+one'].map((line) =>
          isStaged ? line : line.replace('+1 ', '+1,1 '),
        ),
      });
      expect(part('recent-commits')).toBe('');
      expect(asked[0]?.instructions).toMatch(/Write in English\.$/);
    },
  );

  needs('anyName').it(
    'have each kind of change with its own lines',
    async () => {
      const { changes, files, repository, write } = made;
      const at = (name: string) => path.join(repository.root, name);
      repository.write('old.txt', 'a\nb\nc\nd\ne\n');
      repository.write('typed', 'x\n');
      repository.write('run.sh', 'x\n');
      repository.commit('Begin');
      fs.renameSync(at('old.txt'), at('b "q"\tü.txt'));
      fs.appendFileSync(at('b "q"\tü.txt'), 'f\n');
      fs.rmSync(at('typed'));
      fs.symlinkSync('run.sh', at('typed'));
      repository.makeExecutable('run.sh');
      repository.write('look', 'diff --git a/run.sh b/run.sh\n@@ -1 +1 @@\n');
      repository.run(['add', '-A']);
      await write();
      expect(files().sort()).toEqual([
        ...['added look +2 -0', 'modified run.sh +0 -0'],
        ...[
          'renamed old.txt -> "b \\"q\\"\\tü.txt" +1 -0',
          'retyped typed +1 -1',
        ],
      ]);
      expect(changes()).toEqual({
        '"b \\"q\\"\\tü.txt"': [...['@@ -3,3 +3,4 @@', ' c', ' d', ' e', '+f']],
        look: [
          ...['@@ -0,0 +1,2 @@', '+diff --git a/run.sh b/run.sh'],
          '+@@ -1 +1 @@',
        ],
        typed: [
          ...['@@ -1 +0,0 @@', '-x', '@@ -0,0 +1 @@', '+run.sh'],
          '\\ No newline at end of file',
        ],
      });
    },
  );

  it('are none, or none that can be told while files are in conflict', async () => {
    const { asked, repository, write } = made;
    repository.write('a.txt', '1\n');
    repository.commit('Begin');
    // Only its time is another one.
    fs.utimesSync(path.join(repository.root, 'a.txt'), 5, 5);
    expect(await write()).toEqual({ ok: false, error: { kind: 'no-changes' } });
    repository.run(['checkout', '-q', '-b', 'other']);
    repository.write('a.txt', '2\n');
    repository.commit('Two');
    repository.run(['checkout', '-q', 'main']);
    repository.write('a.txt', '3\n');
    repository.commit('Three');
    repository.run(['merge', 'other'], { allowFail: true });
    expect(await write()).toEqual({ ok: false, error: { kind: 'conflicts' } });
    expect(asked).toEqual([]);
  });

  it('leave out a file of which only the time has changed', async () => {
    const { files, repository, write } = made;
    repository.write('a.txt', '1\n');
    repository.write('b.txt', '1\n');
    repository.commit('Begin');
    fs.utimesSync(path.join(repository.root, 'a.txt'), 5, 5);
    repository.write('b.txt', '2\n');
    await write();
    expect(files()).toEqual(['modified b.txt +1 -1']);
  });

  it('have the same form whatever the user has set for git', async () => {
    const { changes, repository, write } = made;
    repository.write('a.txt', '1\n');
    repository.write('b.txt', '1\n');
    repository.commit('Begin');
    repository.write('a.txt', '2\n');
    repository.write('b.txt', '2\n');
    const expected = { ok: true };
    const order = repository.sibling('order');
    fs.writeFileSync(order, 'b.txt\na.txt\n');
    expect(await write()).toMatchObject(expected);
    const before = changes();
    for (const [name, value] of [
      ...[
        ['diff.noprefix', 'true'],
        ['diff.mnemonicPrefix', 'true'],
      ],
      ...[
        ['diff.external', 'false'],
        ['diff.context', '0'],
      ],
      ...[
        ['color.ui', 'always'],
        ['diff.orderFile', order],
      ],
      ...[
        ['core.quotePath', 'true'],
        ['diff.submodule', 'log'],
      ],
    ] as const) {
      repository.run(['config', name, value]);
    }
    expect(await write()).toMatchObject(expected);
    expect(Object.keys(before)).toEqual(['a.txt', 'b.txt']);
    expect(changes()).toEqual(before);
  });
});
