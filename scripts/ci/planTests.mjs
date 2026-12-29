// Tells the workflow which jobs a change needs (.github/workflows/verify.yml): `node scripts/ci/planTests.mjs` prints
//   since=<commit>   what the related tests are found by, and nothing when every test is to run
//   jobs=<JSON>      one entry for each machine, as `jobsFor` gives them
//   cli=<boolean>    whether the command-line tool is to be tried with its oldest Node
// GitHub sets the first two of the variables that it reads, and the workflow the others.
import * as fs from 'node:fs';
import { askGit } from '../test-scope/lib/askGit.mjs';
import { branchPoint } from '../test-scope/lib/branchPoint.mjs';
import { changedFiles } from '../test-scope/lib/changedFiles.mjs';
import { jobsFor } from './plan/jobsFor.mjs';

const { GITHUB_EVENT_NAME, GITHUB_REF, BEFORE = '', INPUTS } = process.env;
const isMaster = GITHUB_REF === 'refs/heads/master';
const isByHand = GITHUB_EVENT_NAME === 'workflow_dispatch';

/** A version without a tag is on its way to its users, and `release/` asks for all tests on all systems. */
const hasNewVersion = () => {
  const manifest = fs.readFileSync('apps/vscode/package.json', 'utf8');
  return askGit('tag', '--list', `v${JSON.parse(manifest).version}`) === '';
};

const since = isMaster ? BEFORE : (branchPoint() ?? '');
const { isEverything, jobs, isCli } = jobsFor({
  ...{ isByHand, isRelease: !isByHand && isMaster && hasNewVersion() },
  changed: changedFiles(since),
  // It is `null` for a run that nobody started by hand.
  inputs: JSON.parse(INPUTS || '{}') ?? {},
});
console.log(`since=${isEverything ? '' : since}`);
console.log(`jobs=${JSON.stringify(jobs)}`);
console.log(`cli=${isCli}`);
