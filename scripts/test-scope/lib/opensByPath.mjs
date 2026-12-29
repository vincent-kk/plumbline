import * as fs from 'node:fs';
import { askGit } from './askGit.mjs';

/** The folders with tests, and what each is made of besides itself. */
const MADE_OF = {
  'apps/cli/': ['packages/tools/'],
  'apps/vscode/': ['packages/'],
  'packages/features/': ['packages/tools/'],
  'packages/tools/': [],
  'scripts/': [],
  'scripts/source-rules/': ['apps/', 'packages/'],
};
/** How a test names a file of the repository that it reads, bundles or starts. */
const OPENS =
  /\b__dirname\b|import\.meta\.(?:dirname|filename|url)|(?:readFileSync|readdirSync)\(\s*'|'package\.json'/;

/**
 * Finds the tests that open files of the repository by their path, of which no import tells, where the change could reach them.
 * @param {readonly string[]} changed - From the top of the repository, in which the script runs.
 * @returns {string[]} Files of tests, and helpers of tests that do it for them.
 */
export function opensByPath(changed) {
  const folders = Object.entries(MADE_OF)
    .filter(([folder, parts]) =>
      changed.some((file) =>
        [folder, ...parts].some((part) => file.startsWith(part)),
      ),
    )
    .map(([folder]) => folder);
  if (folders.length === 0) {
    return [];
  }
  const files = askGit(
    ...['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    ...['--', ...folders],
  );
  return [...new Set(files?.split('\0'))].filter(
    (file) =>
      file.includes('/__tests__/') &&
      file.endsWith('.ts') &&
      fs.existsSync(file) &&
      OPENS.test(fs.readFileSync(file, 'utf8')),
  );
}
