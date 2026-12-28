import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildScenes } from '../lib/buildScenes.mjs';

describe('the extension that draws the collected lines', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'real-scenes-'));
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  it('is built with its manifest, its cases and their files', async () => {
    const places = {
      extension: path.join(folder, 'extension'),
      workspace: path.join(folder, 'workspace'),
    };
    const casesFile = path.join(folder, 'cases.json');
    const cases = [{ path: 'src/a.ts', text: 'one\n' }];
    fs.writeFileSync(casesFile, JSON.stringify({ now: 0, cases }));
    await buildScenes(places, casesFile);
    const read = (name: string) =>
      fs.readFileSync(path.join(places.extension, name), 'utf8');
    const { browser, contributes } = JSON.parse(read('package.json'));
    expect(read(browser)).toContain('PREVIEW_SCENE');
    // VS Code for the Web has no git extension, whose colors the marks use.
    expect(contributes.colors).toContainEqual(
      expect.objectContaining({ id: 'gitDecoration.addedResourceForeground' }),
    );
    expect(read('cases.json')).toBe(fs.readFileSync(casesFile, 'utf8'));
    const file = path.join(places.workspace, '0/src/a.ts');
    expect(fs.readFileSync(file, 'utf8')).toBe('one\n');
  });
});
