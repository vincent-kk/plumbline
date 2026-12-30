import * as vscode from 'vscode';
import { REVIEW_TEXT } from '../../constants/presentation';
import { CAN_OPEN_FILE_CONTEXT_KEY } from '../../constants/views';
import { tellUser } from '../tellUser';
import { createOffers, type Offers } from './createOffers';
import { lineInSight } from './lineInSight';

/** The file on the disk that a comparison is about. */
export interface FileOnDisk {
  readonly uri: vscode.Uri;
  /**
   * Tells whether the pull request is checked out; nothing when the end of a shallow clone hides that. The file of another branch would
   * look like its own.
   */
  readonly isHere: () => Promise<boolean | undefined>;
  /** For each line of the right document the one in the file; the same ones without it. */
  readonly lines?: readonly number[];
}

/** The way from a comparison, which can only be read, to the file that can be changed. */
export interface FileWay extends Pick<
  Offers<FileOnDisk>,
  'offer' | 'restore' | 'dispose'
> {
  /** Opens the file of the comparison in front, at the line in sight, or says that its commits are not checked out. */
  open(): Promise<void>;
}

/** Creates it with no way known. */
export function createFileWay(): FileWay {
  const { dispose, inFront, offer, restore } = createOffers<FileOnDisk>(
    CAN_OPEN_FILE_CONTEXT_KEY,
  );
  return {
    ...{ dispose, offer, restore },
    open: async () => {
      const { pair, value } = inFront() ?? {};
      if (value === undefined) {
        return;
      }
      const { isHere, lines, uri } = value;
      const seen = lineInSight(pair?.right);
      const isKnownHere = await isHere();
      if (!isKnownHere) {
        const { maybeCheckedOut, notCheckedOut } = REVIEW_TEXT;
        tellUser(isKnownHere === undefined ? maybeCheckedOut : notCheckedOut);
        return;
      }
      if (inFront()?.value !== value) {
        // The user went to another tab meanwhile.
        return;
      }
      // VS Code shows an empty line after a last line end, which none of them was.
      const line = lines ? (lines[seen] ?? (lines.at(-1) ?? -1) + 1) : seen;
      await vscode.commands.executeCommand('vscode.open', uri, {
        preview: false,
        selection: new vscode.Range(line, 0, line, 0),
      });
    },
  };
}
