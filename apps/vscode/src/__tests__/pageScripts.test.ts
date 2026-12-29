// filid:contract AC-vscode-page-scripts
import * as path from 'node:path';
import * as vm from 'node:vm';
import * as esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

describe('the scripts of the pages', () => {
  it.each(['graph', 'pull-request'])(
    'ask for the page first, and for nothing of Node: %s',
    async (product) => {
      const { outputFiles } = await esbuild.build({
        ...{ absWorkingDir: ROOT, bundle: true, write: false },
        entryPoints: [`src/features/${product}/view/lib/page/main.ts`],
        ...{ format: 'iife', platform: 'browser', logLevel: 'silent' },
      });
      // An empty context has neither a page nor Node: what is missed first tells which one the files want while they load.
      expect(() =>
        vm.runInNewContext(outputFiles[0]!.text, {
          btoa,
          acquireVsCodeApi: () => ({}),
        }),
      ).toThrow('document is not defined');
    },
  );
});
