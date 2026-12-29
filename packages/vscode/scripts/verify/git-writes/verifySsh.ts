// Checks with the real `ssh` that a fetch does not wait where a terminal would ask, and that its
// failure is told as what the user can do about it.
// Usage: node scripts/measure/runMeasure.mjs scripts/verify/git-writes/verifySsh.ts [--remote <address>]
// It reaches github.com without a key, and writes to a repository of its own in the temporary folder
// only. With `--remote` it also fetches from that address with the keys and settings of the user,
// which must be a small repository. It prints no address, no name and nothing that git said.
import { testWriter } from '@plumbline/core/src/__tests__/helpers/testWriter';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { readMissingAccess } from '@plumbline/core/tools/git';

const LIMIT_MS = 30_000;
const PUBLIC = 'ssh://git@github.com/octocat/Hello-World.git';
/** Neither the settings, nor the known hosts, nor the keys of the user. */
const NOTHING_OF_USER = [
  ...['ssh', '-F', '/dev/null', '-o', 'UserKnownHostsFile=/dev/null'],
  ...['-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'IdentityAgent=none'],
  ...['-o', 'IdentitiesOnly=yes', '-o', 'IdentityFile=/dev/null'],
];

interface Case {
  readonly name: string;
  readonly address: string;
  /** The command for `ssh`; that of the user when missing. */
  readonly ssh?: readonly string[];
  readonly wanted: 'fetched' | 'sign-in' | 'unknown-host';
}

/** Fetches and tells how it ended, in one word. */
async function endOf({ address, ssh }: Case): Promise<string> {
  const repository = TestRepository.create();
  try {
    repository.run(['remote', 'add', 'o', address]);
    const extra: Record<string, string> =
      ssh === undefined ? {} : { GIT_SSH_COMMAND: ssh.join(' ') };
    const force = AbortSignal.timeout(LIMIT_MS);
    const { write } = testWriter(extra);
    const call = { form: 'fetch', remote: 'o' } as const;
    const end = await write(repository, call, { force });
    if (end.kind !== 'exited') {
      return end.kind === 'forced' ? 'waited' : end.kind;
    }
    return end.exitCode === 0
      ? 'fetched'
      : (readMissingAccess(end.text) ?? 'failed for another reason');
  } finally {
    repository.dispose();
  }
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--remote');
  const own = at === -1 ? undefined : process.argv[at + 1];
  const ask = ['-o', 'StrictHostKeyChecking=ask'];
  const accept = ['-o', 'StrictHostKeyChecking=accept-new'];
  const cases: Case[] = [
    {
      ...{ name: 'a host nobody has met', address: PUBLIC },
      ...{ ssh: [...NOTHING_OF_USER, ...ask], wanted: 'unknown-host' },
    },
    {
      ...{ name: 'a user without a key', address: PUBLIC },
      ...{ ssh: [...NOTHING_OF_USER, ...accept], wanted: 'sign-in' },
    },
    ...(own === undefined
      ? []
      : [
          {
            name: 'the given remote',
            address: own,
            wanted: 'fetched',
          } as const,
        ]),
  ];
  let wrong = 0;
  for (const one of cases) {
    const started = performance.now();
    const end = await endOf(one);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    const isRight = end === one.wanted;
    wrong += isRight ? 0 : 1;
    console.log(
      `${isRight ? 'OK   ' : 'WRONG'} ${one.name}: ${end}, ${seconds} s`,
    );
  }
  if (wrong > 0) {
    throw new Error(`${wrong} of ${cases.length} ended in another way.`);
  }
  console.log(`SSH_WRITES_OK cases=${cases.length}`);
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
