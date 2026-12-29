/**
 * The most files that are opened side by side at once. VS Code makes the documents of all of them before it
 * draws one, and its window stands still meanwhile: 2 seconds with 1,000 files, 14 with 3,000 and 76 with 6,700.
 */
export const OPENED_FILES_MAX = 1000;
