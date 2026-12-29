// What `preview:setup` downloads and `preview:clean` deletes, in temporary folders and with
// downloads that are functions of the test. Nothing here reaches the network.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { browserParts } from '../lib/parts/browserParts.mjs';
import { cleanParts } from '../lib/parts/cleanParts.mjs';
import { setUpParts } from '../lib/parts/setUpParts.mjs';
import { webBuildPart } from '../lib/parts/webBuildPart.mjs';

const BUILD = 'vscode-web-stable-c0';

describe('the downloads of the preview', () => {
  let folder: string;
  let said: string[];
  const say = (line: string) => said.push(line);
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-parts-'));
    said = [];
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));
  const put = (name: string, text = '') => {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
  };
  const has = (name: string) => fs.existsSync(path.join(folder, name));

  describe('VS Code for the Web', () => {
    const part = (download = async () => void put(`web/${BUILD}/version`)) =>
      webBuildPart(path.join(folder, 'web'), 'c0', download);

    it('is downloaded once', async () => {
      let downloads = 0;
      const parts = [
        part(async () => {
          downloads += 1;
          put(`web/${BUILD}/version`);
        }),
      ];
      expect(await setUpParts(parts, say)).toBe(true);
      expect(await setUpParts(parts, say)).toBe(true);
      expect(downloads).toBe(1);
      expect(said.join('\n')).toMatch(/^Downloading .*web/);
      expect(said.at(-1)).toMatch(/is there already/);
    });

    it('is not taken for complete when a download stopped halfway', () => {
      put(`web/${BUILD}/package.json`);
      expect(part().isThere()).toBe(false);
    });

    it('is not downloaded into a folder with something else, which would be deleted', async () => {
      put('web/notes.txt');
      expect(await setUpParts([part()], say)).toBe(false);
      expect(has('web/notes.txt')).toBe(true);
      expect(has(`web/${BUILD}`)).toBe(false);
      expect(said.at(-1)).toContain('notes.txt');
    });

    it('leaves nothing behind when the download fails, and says what to do', async () => {
      const parts = [
        part(async () => {
          put(`web/${BUILD}/half`);
          throw new Error('no network');
        }),
      ];
      expect(await setUpParts(parts, say)).toBe(false);
      expect(has(`web/${BUILD}`)).toBe(false);
      expect(said.join('\n')).toMatch(
        /no network[\s\S]*pnpm run vscode preview:setup/,
      );
    });

    it('is deleted without what else is in its folder', () => {
      put(`web/${BUILD}/version`);
      put('web/notes.txt');
      cleanParts([part()], say);
      expect([has(`web/${BUILD}`), has('web/notes.txt')]).toEqual([
        false,
        true,
      ]);
      expect(said[0]).toContain(path.join('web', BUILD));
    });
  });

  describe('the browser', () => {
    const LISTED = [
      { name: 'chromium-headless-shell', revision: '9' },
      { name: 'ffmpeg', revision: '3' },
    ];
    /** A package of playwright-core that uses these browsers, linked from the shared folder. */
    const project = (name: string, browsers: object[]) => {
      const manifest = put(
        `${name}/browsers.json`,
        JSON.stringify({ browsers }),
      );
      put(`cache/.links/${name}`, path.dirname(manifest));
      return path.dirname(manifest);
    };
    const parts = (own: string): ReturnType<typeof webBuildPart>[] =>
      browserParts({
        cache: path.join(folder, 'cache'),
        own,
        install: async () => {},
      });
    beforeEach(() => {
      for (const name of [
        'chromium_headless_shell-9',
        'chromium-9',
        'ffmpeg-3',
      ]) {
        put(`cache/${name}/INSTALLATION_COMPLETE`);
      }
    });

    it('is there once its installation is complete', () => {
      const own = project('own', LISTED);
      expect(parts(own).map((part) => part.isThere())).toEqual([true, true]);
      fs.rmSync(path.join(folder, 'cache/ffmpeg-3/INSTALLATION_COMPLETE'));
      expect(parts(own).map((part) => part.isThere())).toEqual([true, false]);
    });

    it('keeps its link when an unfinished copy is thrown away', () => {
      const [shell] = parts(project('own', LISTED));
      shell?.discard();
      expect(has('cache/chromium_headless_shell-9')).toBe(false);
      expect(has('cache/.links/own')).toBe(true);
    });

    it('is deleted with its link, and nothing else of the shared folder is', () => {
      cleanParts(parts(project('own', LISTED)), say);
      expect(fs.readdirSync(path.join(folder, 'cache')).sort()).toEqual([
        '.links',
        'chromium-9',
      ]);
      expect(has('cache/.links/own')).toBe(false);
    });

    it('stays when another project uses the same one, which is named', () => {
      const own = project('own', LISTED);
      const other = project('other', LISTED.slice(0, 1));
      cleanParts(parts(own), say);
      expect([
        has('cache/chromium_headless_shell-9'),
        has('cache/ffmpeg-3'),
      ]).toEqual([true, false]);
      expect(said.join('\n')).toContain(other);
    });

    it('does not stay for a project that is gone or uses another one', () => {
      const own = project('own', LISTED);
      fs.rmSync(project('gone', LISTED), { recursive: true });
      project('older', [{ name: 'ffmpeg', revision: '2' }]);
      cleanParts(parts(own), say);
      expect(has('cache/chromium_headless_shell-9')).toBe(false);
      expect(has('cache/ffmpeg-3')).toBe(false);
    });
  });

  it('are deleted twice without a complaint', () => {
    const parts = [
      webBuildPart(path.join(folder, 'web'), 'c0', async () => {}),
    ];
    cleanParts(parts, say);
    expect(said).toEqual([expect.stringMatching(/is not there/)]);
  });
});
