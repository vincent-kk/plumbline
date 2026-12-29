// filid:contract AC-scripts-system-knowledge
import { describe, expect, it } from 'vitest';
import { productFiles } from './helpers/productFiles';

const OWNER = 'packages/core/src/tools/platform/';
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/.*/g;
const KNOWLEDGE =
  /process\.platform|os\.platform|['"`](?:win32|darwin)['"`]|path\.(?:sep|delimiter|win32)\b/;

/** They take apart what `path.relative` gave them, which is written in the way of this system. */
const PARTS_OF_RELATIVE = [
  'packages/core/src/features/graph/data/lib/refs/findBrokenRefs.ts',
  'packages/core/src/tools/repo/lib/watch/classifyChange.ts',
  'packages/vscode/src/features/graph/host/lib/runs/utils/unsavedIn.ts',
];

describe('what differs between the systems', () => {
  it('is known to one module', () => {
    const others = productFiles()
      .filter(({ file }) => !file.startsWith(OWNER))
      .filter(({ text }) => KNOWLEDGE.test(text.replace(COMMENT, '')))
      .map(({ file }) => file);
    expect(others).toEqual(PARTS_OF_RELATIVE);
  });
});
