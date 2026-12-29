import type { Filter } from '#vscode/features/pull-request/host';

/** The filters of the made-up folder, as its settings would have them. */
export const FILTERS: readonly Filter[] = [
  { name: 'Hide tests', exclude: ['**/*.test.*', '**/__tests__/**'] },
  { name: 'Hide docs', exclude: ['**/*.md', '**/docs/**'] },
  { name: 'Hide comments', exclude: [], hideCommentOnly: true },
];
