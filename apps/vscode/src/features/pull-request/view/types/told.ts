import type { ToPage } from '#vscode/features/pull-request/host';

/** What the page is told, by its kind. */
export type ToldOf<K extends ToPage['kind']> = Extract<
  ToPage,
  { readonly kind: K }
>;

export type ListShown = ToldOf<'list'>['list'];
export type PullShown = ToldOf<'pull'>['pull'];
export type PullRow = ListShown['rows'][number];
export type PullAbout = PullShown['about'];
export type CommitRow = PullShown['commits'][number];
export type Told = PullShown['told'][number];
/** What became of a press on `Send to GitHub`. */
export type SendEnd = Omit<ToldOf<'sent'>, 'kind'>;
/** What is checked out, and what the button for the branch offers. */
export type BranchShown = ToldOf<'branch'>;
export type BranchButton = NonNullable<BranchShown['button']>;
export type FileRow = ToldOf<'files'>['files'][number];
export type FilterShown = ToldOf<'files'>['filters'][number];
export type FilesView = ToldOf<'files-view'>['filesView'];
export type Viewed = FileRow['viewed'];
export type Whose = NonNullable<ListShown['whose']>;
/** What the form that ends a review holds. */
export type Draft = Omit<ToldOf<'draft'>, 'kind'>;
