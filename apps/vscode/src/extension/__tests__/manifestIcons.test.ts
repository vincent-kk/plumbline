// filid:contract AC-extension-icons
import * as fs from 'node:fs';
import * as path from 'node:path';
import { listFiles, PackageManager } from '@vscode/vsce';
import { describe, expect, it } from 'vitest';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts';
import { TURNING_STYLE } from '#vscode/tools/page-kit';
import { STOP_ICON } from '#vscode/tools/page-kit/constants/glyphs';
import { PULL_TEXT } from '#vscode/tools/pull-words';

const ROOT = path.join(__dirname, '../../..');
const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
);
/** The files are looked for in the whole folder, `out` and the downloaded VS Code too, which takes seconds on a busy machine. */
const LISTING_MS = 60_000;
/** Every picture that is a file; `$(name)` is one of VS Code's own. */
const pictures = [
  ...new Set(
    [
      ...JSON.stringify(manifest).matchAll(
        /"(?:icon|light|dark)":"([^"]+\.(?:svg|png))"/g,
      ),
    ].map(([, file = '']) => file),
  ),
];

describe('the pictures of the extension', () => {
  it(
    'are in the package, without the drawing one of them is made from',
    async () => {
      const packed = await listFiles({
        cwd: ROOT,
        packageManager: PackageManager.None,
      });
      expect(pictures).toHaveLength(5);
      expect(packed).toEqual(expect.arrayContaining(pictures));
      expect(packed.filter((file) => file.endsWith('.svg')).toSorted()).toEqual(
        pictures.filter((file) => file.endsWith('.svg')).toSorted(),
      );
    },
    LISTING_MS,
  );

  it('turn by themselves for what one waits for, as in the pages', () => {
    const [light, dark] = ['light', 'dark'].map((ground) =>
      fs.readFileSync(path.join(ROOT, `assets/turning-${ground}.svg`), 'utf8'),
    );
    for (const style of [light, TURNING_STYLE]) {
      expect(style).toContain('animation: turn 1.5s steps(30) infinite;');
    }
    // A file cannot take a color of the theme, so each has that of the icons beside it.
    expect(light).toContain('fill="#606060"');
    expect(dark).toBe(light?.replace('#606060', '#8C8C8C'));
  });

  it('have the icon of the pages for what stops work', () => {
    const stops = manifest.contributes.commands.filter(
      ({ command }: { readonly command: string }) => command.endsWith('.stop'),
    );
    expect(stops.map(({ icon }: { readonly icon: string }) => icon)).toEqual([
      `$(${STOP_ICON})`,
    ]);
  });

  it('have the unchanged mark of GitHub for every press that opens a page of it in the browser, as the pages have', () => {
    const { icon } = manifest.contributes.commands.find(
      ({ command }: { readonly command: string }) =>
        command === 'plumbline.history.openPull',
    );
    const names = [
      ...[icon.slice(2, -1), PULL_TEXT.open.icon],
      COMMIT_ACTS.actions.commitOnGithub.icon,
    ];
    expect(new Set(names)).toEqual(new Set(['github']));
    expect(Object.keys(manifest.contributes.icons)).toEqual([
      'plumbline-comments-shown',
    ]);
  });

  it('have one for the list of extensions with 256 pixels a side and a transparent ground', () => {
    expect(manifest.icon).toMatch(/\.png$/);
    const png = fs.readFileSync(path.join(ROOT, manifest.icon));
    expect(png.toString('latin1', 1, 4)).toBe('PNG');
    // The head of a PNG: the width, the height, and 6 for colors with a transparency.
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([
      256, 256, 6,
    ]);
  });
});
