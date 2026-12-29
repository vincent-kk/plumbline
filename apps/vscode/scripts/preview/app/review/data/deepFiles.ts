import type { MadeUpFile } from '../madeUpPull';
import { file } from './file';

const DRAWINGS = 'packages/house-app/src/features/drawings';
const PATHS = [
  `${DRAWINGS}/reading/lib/parsers/parseFloorDrawing.ts`,
  `${DRAWINGS}/reading/lib/parsers/parseWallThickness.ts`,
  `${DRAWINGS}/reading/lib/parsers/__tests__/parseFloorDrawing.test.ts`,
  `${DRAWINGS}/reading/lib/parsers/__tests__/fixtures/groundFloorWithTwoStairs.json`,
  `${DRAWINGS}/reading/lib/readDrawing.ts`,
  `${DRAWINGS}/reading/components/DrawingPreview.tsx`,
  `${DRAWINGS}/reading/index.ts`,
  `${DRAWINGS}/printing/printDrawing.ts`,
  'packages/house-app/src/main.ts',
  'packages/house-app/package.json',
  'packages/shared/src/units/metres.ts',
  'docs/drawings.md',
  'package.json',
];

const lineOf = (path: string, when: string) =>
  /\.tsx?$/.test(path) ? `export const told = '${when}';` : `It is ${when}.`;

/** The files of a repository of several packages, some of them eight folders deep. */
export const DEEP_FILES: readonly MadeUpFile[] = PATHS.map((path, at) =>
  file(
    path,
    at % 3 === 0 ? [] : [lineOf(path, 'before')],
    [lineOf(path, 'now')],
    at % 4 === 1 ? 'viewed' : 'unviewed',
  ),
);
