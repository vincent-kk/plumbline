import type * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { REVISION_KIND } from '../../constants/revisionKinds';
import { comparedUri } from '../documents/comparedUri';
import { emptyDocument } from '../documents/emptyDocument';
import { compare } from './compare';

/** A file as a commit has it. */
export interface FileVersion {
  readonly commit: Sha;
  /** The bytes of the path that the file has there. */
  readonly path: Uint8Array;
}

/** Two versions of a file, and what is said of them. */
export interface ComparedVersions {
  /** Missing where the file was not there before. */
  readonly left?: FileVersion | undefined;
  /** Missing where the file is not there after; its own document for the file as it is now. */
  readonly right?: FileVersion | vscode.Uri | undefined;
  /** The path that names the side without a version. */
  readonly name: string;
  readonly title: string;
  /** Where the cursor goes on the right side, counted from 0. */
  readonly line?: number | undefined;
}

/** Opens two versions of a file beside each other, of which only the commits and the paths are known. */
export async function compareVersions(
  wt: RepoWorktree,
  { left, line, name, right, title }: ComparedVersions,
): Promise<void> {
  const documentOf = (
    version: FileVersion | vscode.Uri | undefined,
  ): vscode.Uri => {
    if (version === undefined) {
      return emptyDocument(wt, name);
    }
    if (!('commit' in version)) {
      return version;
    }
    const { commit } = version;
    const path = Buffer.from(version.path);
    return comparedUri(
      wt,
      {
        ...{ kind: REVISION_KIND.file, gitDir: wt.gitDir, commit },
        path: path.toString('hex'),
      },
      path.toString('utf8'),
    );
  };
  await compare(documentOf(left), documentOf(right), title, { line });
}
