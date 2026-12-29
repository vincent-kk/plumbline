// Reads the graph of a real public repository for the graph in the preview, which then has a scene of
// it, and writes it to out/real-graph/graph.json. It has the names and titles of real people, so it
// stays in `out/`, which git ignores.
// Usage: pnpm run vscode collect:graph --source <repository> [--remote origin]
// The source is only read. Of it come the branches of the one remote and the tags that begin with
// `v`, never a branch, a stash or another remote of this machine. Prints GRAPH_COLLECTED.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const OUT = path.resolve('out/real-graph');
/** Between the fields of a commit; no field but the last can hold it. */
const FIELD = String.fromCodePoint(31);

const option = (name: string, fallback?: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return value;
};

function git(cwd: string, args: readonly string[]): string {
  const ran = spawnSync('git', ['-c', 'maintenance.auto=false', ...args], {
    ...{ cwd, encoding: 'utf8', maxBuffer: 1 << 29 },
  });
  if (ran.status !== 0) {
    throw new Error(`git ${args[0]} exited ${ran.status}`);
  }
  return ran.stdout;
}

const linesOf = (text: string) => text.split('\n').filter(Boolean);

const source = path.resolve(option('source'));
const remote = option('remote', 'origin');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-graph-'));
try {
  git(folder, ['init', '-q', '--bare']);
  git(folder, [
    ...['fetch', '-q', '--no-tags', source],
    `+refs/remotes/${remote}/*:refs/remotes/origin/*`,
    '+refs/tags/v*:refs/tags/v*',
  ]);
  const format = ['%H', '%P', '%at', '%an', '%s'].join('%x1f');
  const order = ['--date-order', '--branches', '--remotes', '--tags'];
  const commits = linesOf(
    git(folder, ['log', ...order, `--format=${format}`]),
  ).map((line) => {
    const [id = '', parents = '', at, author, ...subject] = line.split(FIELD);
    const own = parents.split(' ').filter(Boolean);
    return [id, own, Number(at), author, subject.join(FIELD)];
  });
  const refs = linesOf(
    git(folder, [
      'for-each-ref',
      `--format=${['%(refname)', '%(objectname)', '%(*objectname)', '%(committerdate:unix)'].join('%1f')}`,
    ]),
  )
    .map((line) => line.split(FIELD))
    .filter(([ref]) => ref !== 'refs/remotes/origin/HEAD')
    .map(([ref, id, peeled, at]) => [ref, peeled || id, Number(at)]);
  fs.mkdirSync(OUT, { recursive: true });
  const name = path.basename(source);
  const file = path.join(OUT, 'graph.json');
  fs.writeFileSync(file, JSON.stringify({ name, commits, refs }));
  console.log(`GRAPH_COLLECTED commits=${commits.length} refs=${refs.length}`);
} finally {
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
