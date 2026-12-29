// Tells the workflow whether nothing but documents changed since a commit, so that it leaves out what they cannot break:
//   node scripts/ci/tellChanges.mjs <commit>
// It prints `only-documents=true` or `only-documents=false`. When it cannot know, everything is to run.
import { spawnSync } from 'node:child_process';

/** Tests hold it against the licences of what is in the package, so it counts as code. */
const TESTED = 'packages/vscode/NOTICE.md';
/** The pictures of the README. */
const PICTURES = 'assets/page/';

const isDocument = (file) =>
  (file.endsWith('.md') && file !== TESTED) || file.startsWith(PICTURES);

const [from = ''] = process.argv.slice(2);
// Both names of a file that moved: code can become a document.
const { status, stdout } = spawnSync(
  'git',
  [
    'diff',
    '--name-only',
    '--no-renames',
    '-z',
    '--end-of-options',
    from,
    'HEAD',
  ],
  { encoding: 'utf8' },
);
const files = stdout?.split('\0').filter(Boolean) ?? [];
const isOnly = status === 0 && files.length > 0 && files.every(isDocument);
console.log(`only-documents=${isOnly}`);
