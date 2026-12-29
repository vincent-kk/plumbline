import {
  escapeHtml,
  nameToken,
  piece,
  type Html,
} from '@plumbline/core/tools/safe-text';
import { TIME_WORDS } from '#vscode/tools/time-words';
import { FILE_KINDS, type FileKind } from '#vscode/tools/commit-facts';
import { SIDE_BAR } from '../../constants/presentation';
import type { ShownCommit } from '../../types/detailsModel';
import { drawIcon } from './drawIcon';

/** The kinds as they are shown. */
const ORDER: readonly FileKind[] = ['A', 'M', 'R', 'D'];

/** Draws how many files changed: by git's letters, as a number, or why they are not counted. */
export function drawFiles(files: NonNullable<ShownCommit['files']>): Html {
  if ('note' in files) {
    return drawIcon(files.note.icon, files.note.text);
  }
  if ('total' in files) {
    const [, many] = SIDE_BAR.files;
    const text = `${files.total.toLocaleString(TIME_WORDS.dateLocale)} ${many}`;
    return piece`<span class="quiet">${escapeHtml(text)}</span>`;
  }
  const { byKind } = files;
  return piece`${ORDER.filter((kind) => byKind[kind] > 0).map((kind) => {
    const count = byKind[kind];
    const name = escapeHtml(`${count} ${FILE_KINDS[kind].word}`);
    return piece`<span class="${nameToken(kind)}" role="img" aria-label="${name}" title="${name}">${count}${nameToken(kind)}</span>`;
  })}`;
}
