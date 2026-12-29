import { REF_FOLDER } from '#core/features/graph/data';
/** The folders of names, with git's words for what is merged from them. */
const KINDS = [
  [REF_FOLDER.branches, 'branch'],
  [REF_FOLDER.remoteBranches, 'remote-tracking branch'],
  [REF_FOLDER.tags, 'tag'],
  // Such as that of a pull request, which git calls by its whole name.
  ['', 'reference'],
] as const;

/** Gives what the title of a merge says of a whole reference name. */
export function mergedName(ref: string) {
  const [folder, of] =
    KINDS.find(([begin]) => ref.startsWith(begin)) ?? KINDS[3];
  return { of, name: ref.slice(folder.length) };
}
