import type { MadeUpCommit, MadeUpRepository } from '../data/madeUpRepository';
import type { Search } from '#vscode/features/graph/host';

/**
 * Finds the rows that have a text in their title, the author, the id or a reference.
 * @returns The rows from the top; nothing when the text is no regular expression.
 */
export function findRows(
  rows: readonly MadeUpCommit[],
  { refs }: Pick<MadeUpRepository, 'refs'>,
  { isCaseSensitive, isPattern, text }: Search,
): readonly number[] | undefined {
  if (text === '') {
    return [];
  }
  const names = new Map<string, string>();
  const { branches, remoteBranches, tags } = refs;
  [...branches, ...remoteBranches, ...tags].forEach(({ commit, name }) =>
    names.set(commit, `${names.get(commit) ?? ''} ${name}`),
  );
  const plain = text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
  let wanted: RegExp;
  try {
    wanted = new RegExp(isPattern ? text : plain, isCaseSensitive ? '' : 'i');
  } catch {
    return undefined;
  }
  return rows.flatMap(({ author, commit, subject }, row) => {
    const places = [subject, author, commit, names.get(commit) ?? ''];
    return places.some((one) => wanted.test(one)) ? [row] : [];
  });
}
