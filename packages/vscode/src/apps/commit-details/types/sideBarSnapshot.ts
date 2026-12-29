import type { FilesModel } from './filesModel';
import type { DetailsModel } from './detailsModel';

type ShownRows = readonly { readonly text: string; readonly detail?: string }[];

/** What each view showed last, for tests. */
export interface SideBarSnapshot {
  readonly commitDetails: DetailsModel;
  readonly changedFiles: FilesModel;
  readonly lineHistory: ShownRows;
  readonly fileHistory: ShownRows;
}
