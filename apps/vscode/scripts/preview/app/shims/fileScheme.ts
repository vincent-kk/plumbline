// Takes the place of packages/core/src/tools/repo/constants/fileScheme.ts in the preview's bundle (see
// lib/build/buildPreview.mjs): the folder of the preview is not on a disk VS Code knows, so its
// files have this scheme.
export const FILE_SCHEME = 'vscode-test-web';
