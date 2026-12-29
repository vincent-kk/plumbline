// Runs the unit tests that a change can break, and no other:
//   pnpm run test:related [--since=<commit>] [options and files of Vitest]
// Without a commit it takes the point at which the branch left `master` of GitHub, and what is not committed always counts. When it
// cannot know what changed, or when every test rests on it, all of them run.
import * as path from 'node:path';
import { parseCLI, startVitest } from 'vitest/node';
import { branchPoint } from './lib/branchPoint.mjs';
import { changedFiles } from './lib/changedFiles.mjs';
import { isForEveryTest } from './lib/isForEveryTest.mjs';
import { opensByPath } from './lib/opensByPath.mjs';

const SINCE = '--since=';
const words = process.argv.slice(2);
const given = words.find((word) => word.startsWith(SINCE));
const since = given?.slice(SINCE.length) ?? branchPoint() ?? '';
const changed = changedFiles(since);
const reason =
  changed === undefined
    ? 'what changed is not known'
    : changed.find(isForEveryTest);

const { filter, options } = parseCLI([
  ...['vitest', 'run'],
  ...words.filter((word) => word !== given),
]);
if (reason === undefined) {
  const related = [...changed, ...opensByPath(changed)];
  console.log(`Tests of ${changed.length} files changed since ${since}`);
  Object.assign(options, {
    related: related.map((file) => path.resolve(file)),
    // Vitest would run everything for any `package.json`, whose readers are found by `opensByPath`.
    ...{ forceRerunTriggers: [], passWithNoTests: true },
  });
} else {
  console.log(`Every test: ${reason}`);
}
const vitest = await startVitest('test', filter, options);
await vitest.exit();
