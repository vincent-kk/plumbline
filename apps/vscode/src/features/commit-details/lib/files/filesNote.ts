import { COMMIT_ACTS } from '#vscode/tools/commit-facts';
import { TIME_WORDS } from '#vscode/tools/time-words';
import { SIDE_BAR } from '../../constants/presentation';
import type { FilesModel } from '../../types/filesModel';

/** Tells above the list what its rows do not say, if there is something. */
export function filesNote(model: FilesModel): string | undefined {
  const { cut, none, unread } = SIDE_BAR.changedFiles;
  switch (model.kind) {
    case 'note':
      return model.text;
    case 'unread':
      return unread;
    case 'waiting':
      return undefined;
    case 'files': {
      const { files, parentIsMissing, total } = model.listed;
      const [first, of, listed] = cut;
      const [some, all] = [files.length, total].map((count) =>
        count.toLocaleString(TIME_WORDS.dateLocale),
      );
      const notes = [
        ...(parentIsMissing ? [COMMIT_ACTS.commitFiles.parentMissing] : []),
        ...(total === 0 ? [none] : []),
        ...(files.length < total
          ? [`${first} ${some} ${of} ${all} ${listed}`]
          : []),
      ];
      return notes.length === 0 ? undefined : notes.join(' ');
    }
  }
}
