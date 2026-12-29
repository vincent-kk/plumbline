// The clone sharing sample (cards cs-8 and cs-10): two
// independent clones (one with hostile settings, repacked, with a commit graph), a linked
// worktree, a shallow clone and four attacked clones share one disk store; 60 files of
// HEAD in three size bands, chosen with a fixed seed.
// Answers go through the src/ modules; the setup clones start git directly,
// because the layer clones nothing. The source is only read: A and B copy it with
// `clone --no-local --no-hardlinks`, into a new folder of its own in the scratch folder, which is deleted at the end.
// Usage: pnpm run vscode verify:clones --source <repository> --work <scratch folder>
// The source needs more than 200 commits: the shallow clone of a shorter history lacks nothing and shares all entries.
// Prints CLONES_OK when every sharing check holds.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  createBlameEngine,
  type FileBlame,
} from '@plumbline/tools/blame-engine';
import { runBlame } from '@plumbline/tools/src/blame-engine/lib/engine/runBlame';
import { sameTable } from '@plumbline/tools/src/blame-engine/lib/engine/sameTable';
import { serializeKey } from '@plumbline/tools/src/blame-engine/lib/entry/serializeKey';
import { blameOptionsFor } from '@plumbline/tools/src/blame-engine/lib/options/blameOptionsFor';
import { hashIgnoreRevsFile } from '@plumbline/tools/src/blame-engine/lib/options/hashIgnoreRevsFile';
import { createDiskCacheStore } from '@plumbline/tools/src/cache-store/shard-store/lib/store/createDiskCacheStore';
import { createGitRunner } from '@plumbline/tools/git';
import { createKeyMemory } from '@plumbline/tools/key-memory';
import { createRepoLocator, type RepoWorktree } from '@plumbline/tools/repo';
import { mulberry32, SEED } from '../samples/seededSample';

const option = (name: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`missing --${name}`);
  }
  return path.resolve(value);
};
const SOURCE = option('source');
fs.mkdirSync(option('work'), { recursive: true });
const WORK = fs.mkdtempSync(path.join(option('work'), 'clones-'));
const SETTINGS = { detectMovedLines: true, useIgnoreRevsFile: true };
const PER_BAND = 20;

/** Setup only: starts git directly with no global or system configuration. */
const git = (cwd: string, args: readonly string[]) => {
  const result = spawnSync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
    },
    maxBuffer: 1 << 30,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')}: ${result.stderr.toString()}`);
  }
  return result.stdout;
};

const runner = createGitRunner({ environment: process.env, processorCount: 8 });
const locator = createRepoLocator(runner);
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ??
  Number.NaN;

/** The worktree record of a clone, through the product locator. */
async function worktreeOf(root: string, file: string): Promise<RepoWorktree> {
  const located = await locator.locate(path.join(root, file));
  if (!located.ok || located.value === undefined) {
    throw new Error(`cannot locate ${root}`);
  }
  return located.value.worktree;
}

/** The sample: three size bands of regular text files of `head`, 20 each. */
function sampleFiles(root: string, head: string): string[] {
  const entries = git(root, ['ls-tree', '-r', '-l', '-z', head])
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((entry) => {
      const [meta = '', file = ''] = entry.split('\t');
      const [mode, type, oid, size] = meta.split(/\s+/);
      return { mode, type, oid: oid ?? '', size: Number(size), file };
    })
    .filter(
      (e) => e.type === 'blob' && (e.mode === '100644' || e.mode === '100755'),
    )
    .sort((a, b) => a.size - b.size || (a.file < b.file ? -1 : 1));
  const random = mulberry32(SEED);
  const isBinary = (oid: string) =>
    git(root, ['cat-file', 'blob', oid]).subarray(0, 8000).includes(0);
  return [0, 1, 2].flatMap((band) => {
    const order = entries.slice(
      Math.floor((band * entries.length) / 3),
      Math.floor(((band + 1) * entries.length) / 3),
    );
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    return order
      .filter((e) => !isBinary(e.oid))
      .slice(0, PER_BAND)
      .map((e) => e.file);
  });
}

async function main(): Promise<boolean> {
  const at = (name: string) => path.join(WORK, name);
  const head = git(SOURCE, ['rev-parse', 'HEAD']).toString().trim();
  git(WORK, ['clone', '-q', '--no-local', '--no-hardlinks', SOURCE, at('A')]);
  git(WORK, ['clone', '-q', '--no-local', '--no-hardlinks', SOURCE, at('B')]);
  for (const [key, value] of [
    ['diff.algorithm', 'histogram'],
    ['core.abbrev', '12'],
    ['log.diffMerges', 'combined'],
    ['diff.relative', 'true'],
    ['blame.coloring', 'highlightRecent'],
    ['diff.renames', 'copies'],
    ['i18n.logOutputEncoding', 'ISO-8859-1'],
    ['diff.indentHeuristic', 'false'],
    ['blame.showRoot', 'true'],
    ['blame.markIgnoredLines', 'false'],
    ['blame.ignoreRevsFile', '.git-blame-ignore-revs-missing'],
    ['core.quotePath', 'true'],
    ['log.showSignature', 'true'],
  ] as const) {
    git(at('B'), ['config', '--local', key, value]);
  }
  git(at('B'), ['repack', '-a', '-d', '-q']);
  git(at('B'), ['commit-graph', 'write', '--reachable', '--changed-paths']);
  git(at('A'), ['worktree', 'add', '-q', '--detach', at('C'), head]);
  git(WORK, ['clone', '-q', '--depth', '200', `file://${SOURCE}`, at('D')]);
  const attacks: Record<string, (root: string) => void> = {
    mailmap: (root) => {
      fs.writeFileSync(
        path.join(root, '.mailmap'),
        'Mapped Author <mapped@example.invalid> <noreply@github.com>\n',
      );
      git(root, ['config', 'mailmap.file', path.join(root, '.mailmap')]);
    },
    replace: (root) => git(root, ['replace', '-f', `${head}^`, `${head}~3`]),
    grafts: (root) =>
      fs.writeFileSync(
        path.join(root, '.git', 'info', 'grafts'),
        `${head} ${git(root, ['rev-parse', `${head}~20`])
          .toString()
          .trim()}\n`,
      ),
    textconv: (root) => {
      fs.writeFileSync(path.join(root, '.gitattributes'), '* diff=upper\n');
      git(root, ['config', 'diff.upper.textconv', 'rev']);
    },
  };
  for (const name of Object.keys(attacks)) {
    git(WORK, ['clone', '-q', '--shared', at('A'), at(`E-${name}`)]);
    attacks[name]!(at(`E-${name}`));
  }
  const files = sampleFiles(at('A'), head);
  const folder = at('cache');
  const store = () => {
    const made = createDiskCacheStore({
      folder,
      limits: () => ({
        maxBytes: 4096 * 1024 * 1024,
        maxIdleMs: 90 * 86_400_000,
      }),
      defer: (task, delayMs) => {
        if (delayMs === 0) {
          setImmediate(task);
        }
        return { cancel: () => {} };
      },
    });
    return made;
  };
  /** Opens every sample file in one clone with a fresh engine and store instance. */
  const pass = async (clone: string) => {
    const cache = store();
    await cache.ready;
    const engine = createBlameEngine({
      runner,
      keys: createKeyMemory(runner),
      store: cache,
      settings: () => SETTINGS,
    });
    const wt = await worktreeOf(at(clone), files[0]!);
    const rows = [];
    for (const file of files) {
      const started = performance.now();
      const answer = await engine.blameFile(wt, Buffer.from(file), head);
      rows.push({ file, ms: performance.now() - started, answer });
    }
    cache.close();
    return rows;
  };
  const first = await pass('A');
  const failedA = first.filter(
    (row) => !row.answer.ok || row.answer.value.source !== 'git',
  );
  const second = await pass('A');
  const clones = { B: await pass('B'), C: await pass('C') };
  attacks.mailmap!(at('B'));
  const bMailmap = await pass('B');
  const shallow = await pass('D');
  const hits = (rows: Awaited<ReturnType<typeof pass>>) =>
    rows.filter((row) => row.answer.ok && row.answer.value.source === 'cache')
      .length;
  const tableOf = new Map(
    first.flatMap((row) =>
      row.answer.ok && row.answer.value.key
        ? [
            [
              serializeKey(row.answer.value.key).toString(),
              row.answer.value.blame,
            ] as const,
          ]
        : [],
    ),
  );
  const attackRows: string[] = [];
  let violations = 0;
  for (const name of Object.keys(attacks)) {
    const root = at(`E-${name}`);
    const keys = createKeyMemory(runner);
    const wt = await worktreeOf(root, files[0]!);
    const options = blameOptionsFor(
      SETTINGS,
      hashIgnoreRevsFile(root),
      new Set(),
    );
    let sameKey = 0;
    let different = 0;
    for (const file of files) {
      const key = await keys.keyFor(
        wt,
        Buffer.from(file),
        head,
        options.keyText,
      );
      const shared: FileBlame | undefined = key.ok
        ? tableOf.get(serializeKey(key.value).toString())
        : undefined;
      if (shared === undefined) {
        continue;
      }
      sameKey += 1;
      const fresh = await runBlame(
        runner,
        wt,
        Buffer.from(file),
        head,
        options,
      );
      different += fresh.ok && sameTable(fresh.value.blame, shared) ? 0 : 1;
    }
    violations += different;
    attackRows.push(`| ${name} | ${sameKey}/${files.length} | ${different} |`);
  }
  const total = files.length;
  const lines = [
    `source HEAD ${head}, ${total} files, git ${(await runner.version()).ok ? 'ok' : 'unknown'}`,
    '',
    '| clone | cache answers | median ms |',
    '| --- | --- | --- |',
    `| A, first open (blame) | ${hits(first)}/${total} | ${median(first.map((r) => r.ms)).toFixed(1)} |`,
    `| A, second open, new store instance | ${hits(second)}/${total} | ${median(second.map((r) => r.ms)).toFixed(1)} |`,
    `| B, independent clone with hostile settings | ${hits(clones.B)}/${total} | ${median(clones.B.map((r) => r.ms)).toFixed(1)} |`,
    `| C, linked worktree of A | ${hits(clones.C)}/${total} | ${median(clones.C.map((r) => r.ms)).toFixed(1)} |`,
    `| B with .mailmap and mailmap.file | ${hits(bMailmap)}/${total} | ${median(bMailmap.map((r) => r.ms)).toFixed(1)} |`,
    `| D, shallow clone of depth 200 | ${hits(shallow)}/${total} | ${median(shallow.map((r) => r.ms)).toFixed(1)} |`,
    '',
    '| attack | same key as A | same key, other table |',
    '| --- | --- | --- |',
    ...attackRows,
  ];
  console.log(lines.join('\n'));
  fs.rmSync(WORK, { recursive: true, force: true });
  return (
    failedA.length === 0 &&
    hits(second) === total &&
    hits(clones.B) === total &&
    hits(clones.C) === total &&
    hits(bMailmap) === total &&
    hits(shallow) === 0 &&
    violations === 0
  );
}

void main().then(
  (ok) => {
    console.log(ok ? 'CLONES_OK' : 'CLONES_FAILED');
    process.exit(ok ? 0 : 1);
  },
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
