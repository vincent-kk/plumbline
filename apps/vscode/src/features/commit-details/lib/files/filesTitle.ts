import { TIME_WORDS } from '#vscode/tools/time-words';
import { SIDE_BAR } from '../../constants/presentation';
import type { FilesModel } from '../../types/filesModel';

/** Names the list, with the number of the files once it is known. */
export function filesTitle(model: FilesModel): string {
  const { name } = SIDE_BAR.changedFiles;
  if (model.kind !== 'files') {
    return name;
  }
  const { total } = model.listed;
  return `${name} (${total.toLocaleString(TIME_WORDS.dateLocale)})`;
}
