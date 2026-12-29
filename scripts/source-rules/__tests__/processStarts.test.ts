// filid:contract AC-scripts-process-starts
import { describe, expect, it } from 'vitest';
import { productFiles } from './helpers/productFiles';

/** An import of types only leaves nothing in the code that runs. */
const TYPES_ONLY = /import type [^;]*;/g;
const STARTER = /['"`](?:node:)?child_process['"`]/;
const CALL = /\bstartChild\(/;
/** It also starts what the system itself has for ending processes. */
const OWNER = 'packages/tools/src/platform/';

const filesWith = (pattern: RegExp) =>
  productFiles()
    .filter(({ text }) => pattern.test(text.replace(TYPES_ONLY, '')))
    .map(({ file }) => file);

describe('the places that start a process', () => {
  it('are one for all of them', () => {
    expect(filesWith(STARTER)).toEqual([
      'packages/tools/src/platform/lib/process/startChild.ts',
    ]);
  });

  it('and it is called for git, for gh and for the programs of models', () => {
    const callers = filesWith(CALL).filter((file) => !file.startsWith(OWNER));
    expect(callers).toEqual([
      'packages/tools/src/git/lib/process/startGit.ts',
      'packages/tools/src/github/lib/gh/startGh.ts',
      'packages/tools/src/text-model/lib/program/startProgram.ts',
    ]);
  });
});
