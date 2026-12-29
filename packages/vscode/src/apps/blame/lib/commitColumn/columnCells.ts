import * as vscode from 'vscode';
import {
  type CommitInfo,
  isUncommitted,
} from '@plumbline/core/tools/blame-engine';
import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import type { Sha } from '@plumbline/core/tools/git';
import { cutBeforeNumber } from '@plumbline/core/tools/safe-text';
import { formatRelativeTime } from '#vscode/tools/time-words';
import { PRESENTATION } from '../../constants/presentation';

/** What a commit is told with. */
export interface Telling {
  readonly infos: ReadonlyMap<Sha, CommitInfo>;
  /** Gives the address of a picture in its size; nothing for a line that is not committed. */
  readonly pictureOf: (commit: Sha) => vscode.Uri | undefined;
  /** How many pixels a picture is let down below the line on which the letters stand. */
  readonly drop: number;
  readonly nowSeconds: number;
  /** How many letters of a title there is room for. */
  readonly titleWidth: number;
}

/** The cells of one line that tells of a commit. */
export interface ColumnCells {
  readonly when: vscode.DecorationOptions;
  readonly picture: vscode.DecorationOptions;
  readonly title: vscode.DecorationOptions;
}

const EMPTY = { contentText: PRESENTATION.commitColumn.empty };
const textOr = (text: string | undefined) =>
  text ? { contentText: text } : EMPTY;

/**
 * Makes the cells of a line. A commit whose names are not known has empty ones.
 * @param line - The line, counted from 0.
 */
export function columnCells(
  { commit, line }: { readonly commit: Sha; readonly line: number },
  { drop, infos, nowSeconds, pictureOf, titleWidth }: Telling,
): ColumnCells {
  const range = new vscode.Range(line, 0, line, 0);
  const info = infos.get(commit);
  const title = isUncommitted(commit)
    ? COMMIT_TEXT.notCommitted
    : info?.summary;
  const picture = pictureOf(commit);
  return {
    when: {
      range,
      renderOptions: {
        before: textOr(info && formatRelativeTime(nowSeconds, info.authorTime)),
      },
    },
    picture: {
      range,
      renderOptions: {
        before:
          picture === undefined
            ? EMPTY
            : {
                contentIconPath: picture,
                // VS Code has no option for the height, but writes this one into its style as it is.
                textDecoration: `none; vertical-align: -${drop}px`,
              },
      },
    },
    title: {
      range,
      renderOptions: {
        before: textOr(title && cutBeforeNumber(title, titleWidth)),
      },
    },
  };
}
