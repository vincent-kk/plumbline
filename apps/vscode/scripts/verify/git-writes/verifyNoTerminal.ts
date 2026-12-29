// Checks that no call that changes a repository waits for the terminal it was started from.
// Usage, in a terminal: node scripts/measure/runMeasure.mjs scripts/verify/git-writes/verifyNoTerminal.ts
// It works on a repository of its own in the temporary folder, with programs that ask in the
// terminal as `ssh`, a credential helper, a signing program, an editor and a hook may, and ends
// with NO_WRITE_WAITS or with what waited. It starts no `ssh` and reaches no network.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { testWriter } from '@plumbline/core/src/__tests__/helpers/testWriter';
import type { WriteCall } from '@plumbline/core/src/tools/git/types/writeCall';

/** Longer than any of the calls needs. */
const LIMIT_MS = 5_000;
/** Opens the device itself, and so finds a terminal wherever its input comes from. */
const ASKS = 'printf "Password: " >/dev/tty && read answer </dev/tty';

function hasTerminal(): boolean {
  try {
    fs.closeSync(fs.openSync('/dev/tty', 'r+'));
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  if (!hasTerminal()) {
    throw new Error(
      'Start this in a terminal; there is none to wait for here.',
    );
  }
  const repository = TestRepository.create();
  try {
    const ask = repository.sibling('ask');
    fs.writeFileSync(ask, `#!/bin/sh\n${ASKS}\n`, { mode: 0o755 });
    repository.write('a', '1');
    repository.commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('b', '1');
    const id = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('c', '1');
    const start = repository.commit('Two');
    repository.run(['remote', 'add', 'o', 'ssh://host.invalid/r']);
    const fetch: WriteCall = { form: 'fetch', remote: 'o' };
    const merge: WriteCall = { form: 'merge', id, message: 'Merged' };
    const hook = path.join(repository.root, '.git/hooks/pre-merge-commit');
    const cases: [string, WriteCall, Record<string, string>, string[]][] = [
      ['a program like ssh', fetch, { GIT_SSH_COMMAND: ask }, []],
      ['a signing program', merge, {}, ['gpg.program', ask]],
      ['an editor', { form: 'revert', id: start }, { GIT_EDITOR: ask }, []],
      ['a hook', merge, {}, ['core.hooksPath', path.dirname(hook)]],
    ];
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    const waited: string[] = [];
    for (const [name, call, extra, setting] of cases) {
      if (name === 'a hook') {
        fs.copyFileSync(ask, hook);
      }
      const isSigned = name === 'a signing program';
      repository.run(['config', 'commit.gpgSign', String(isSigned)]);
      if (setting.length > 0) {
        repository.run(['config', ...setting]);
      }
      const force = AbortSignal.timeout(LIMIT_MS);
      const end = await testWriter(extra).write(repository, call, { force });
      const ended = end.kind === 'exited' ? `exit ${end.exitCode}` : end.kind;
      console.log(
        `${end.kind === 'exited' ? 'ends ' : 'WAITS'} ${name}: ${ended}`,
      );
      if (end.kind !== 'exited') {
        waited.push(name);
      }
      repository.run(['reset', '-q', '--hard', start]);
    }
    if (waited.length > 0) {
      throw new Error(`These waited: ${waited.join(', ')}`);
    }
    console.log(`NO_WRITE_WAITS cases=${cases.length}`);
  } finally {
    repository.dispose();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
