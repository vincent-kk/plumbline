import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { gitPath } from '#tools/__tests__/helpers/gitPath';

/** Files the hostile configuration points at, and the configuration itself. */
export interface HostileSettings {
  /** The 22 hostile configuration keys, with values. */
  readonly keys: Readonly<Record<string, string>>;
  /** A mailmap that renames the synthetic author. */
  readonly mailmap: string;
  /** A global configuration file holding all 22 keys. */
  readonly globalConfig: string;
  /** Removes the folder holding these files. */
  dispose(): void;
}

/**
 * Writes the hostile textconv driver, mailmap and global configuration into a new
 * temporary folder.
 *
 * @returns The settings; the caller disposes them.
 */
export function hostileSettings(): HostileSettings {
  // Git reads a `\\` in a file of settings as the beginning of another sign.
  const dir = gitPath(
    fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-hostile-')),
    ),
  );
  const upper = path.posix.join(dir, 'upper.cjs');
  fs.writeFileSync(
    upper,
    "process.stdout.write(require('fs').readFileSync(process.argv[2], 'utf8').toUpperCase());\n",
  );
  const mailmap = path.posix.join(dir, 'hostile.mailmap');
  fs.writeFileSync(
    mailmap,
    'Mapped Author <mapped@example.invalid> <author@example.invalid>\n',
  );
  const keys: Record<string, string> = {
    'diff.algorithm': 'histogram',
    'diff.indentHeuristic': 'false',
    'core.quotePath': 'false',
    'blame.showRoot': 'true',
    // The opposite of the pins of card git-13, so a pin that stops working shows.
    'blame.markIgnoredLines': 'false',
    'blame.markUnblamableLines': 'false',
    'blame.ignoreRevsFile': '.git-blame-ignore-revs',
    'i18n.logOutputEncoding': 'ISO-8859-1',
    'diff.up.textconv': `'${gitPath(process.execPath)}' '${upper}'`,
    'log.diffMerges': 'combined',
    'diff.relative': 'true',
    'diff.renames': 'copies',
    'log.showSignature': 'true',
    'color.ui': 'always',
    'blame.coloring': 'highlightRecent',
    'color.blame.highlightRecent': 'blue,12 month ago,white',
    'core.pager': 'less',
    'blame.date': 'iso',
    'log.mailmap': 'true',
    'mailmap.file': mailmap,
    'log.showRoot': 'false',
    'core.useReplaceRefs': 'true',
  };
  const globalConfig = path.join(dir, 'hostile-global.gitconfig');
  fs.writeFileSync(
    globalConfig,
    Object.entries(keys)
      .map(([key, value]) => configSection(key, value))
      .join(''),
  );
  return {
    keys,
    mailmap,
    globalConfig,
    dispose: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

/**
 * @param key - A dotted key such as `diff.up.textconv`.
 * @param value - Its value.
 * @returns The key as an INI section.
 */
function configSection(key: string, value: string): string {
  const parts = key.split('.');
  const name = parts.pop();
  const [section, ...subsection] = parts;
  const sub = subsection.length > 0 ? ` "${subsection.join('.')}"` : '';
  return `[${section}${sub}]\n\t${name} = ${value}\n`;
}
