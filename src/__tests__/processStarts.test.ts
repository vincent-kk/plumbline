// filid:contract AC-src-process-starts
import { describe, expect, it } from 'vitest';
import { productFiles } from './helpers/productFiles';

/** An import of types only leaves nothing in the code that runs. */
const TYPES_ONLY = /import type [^;]*;/g;
const STARTER = /['"`](?:node:)?child_process['"`]/;
const CALL = /\bstartChild\(/;
/** It also starts what the system itself has for ending processes. */
const OWNER = 'tools/platform/';

const filesWith = (pattern: RegExp) =>
  productFiles()
    .filter(({ text }) => pattern.test(text.replace(TYPES_ONLY, '')))
    .map(({ file }) => file);

describe('the places that start a process', () => {
  it('are one for all of them', () => {
    expect(filesWith(STARTER)).toEqual([
      'tools/platform/lib/process/startChild.ts',
    ]);
  });

  it('and it is called for git, for gh and for the programs of models', () => {
    const callers = filesWith(CALL).filter((file) => !file.startsWith(OWNER));
    expect(callers).toEqual([
      'tools/git/lib/process/startGit.ts',
      'tools/github/lib/gh/startGh.ts',
      'tools/text-model/lib/program/startProgram.ts',
    ]);
  });
});
