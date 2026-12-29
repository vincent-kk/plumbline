import * as path from 'node:path';

/**
 * Makes git's globs of a rule as the user wrote it (card `prv-5`): one without a folder holds
 * in every folder, for files and for folders of that name, and a leading slash means the top
 * of the repository, which is git's reading of any other rule.
 * One that ends in a plain name holds for what is in a folder of that name too.
 * @returns The globs; none for a rule that names the top itself, which would match every path.
 *   One that leaves the repository is given as it is, so that git refuses it.
 */
export function toPathRules(rule: string): readonly string[] {
  const text = rule.trim();
  const glob = path.posix.normalize(text.replace(/^\/+/, ''));
  const name = glob.replace(/\/$/, '');
  if (name === '.') {
    return [];
  }
  // git matches whole paths, so a folder without `/**` would hide nothing, without a word.
  const isName = !/[*?[\\]/.test(path.posix.basename(name));
  const isAnywhere = !text.replace(/\/$/, '').includes('/') && name !== '..';
  if (isAnywhere) {
    return [`**/${name}`, `**/${name}/**`];
  }
  return isName ? [name, `${name}/**`] : [glob];
}
