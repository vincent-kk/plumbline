// filid:contract AC-extension-palette
import * as fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GRAPH_STYLE } from '#vscode/features/graph/view/constants/graphStyle';
import { REVIEW_STYLE } from '#vscode/features/pull-request/view/constants/reviewStyle';
import { ACCENT_COLOR, PALETTE } from '#vscode/tools/palette';

const { contributes }: typeof import('../../../package.json') = JSON.parse(
  fs.readFileSync('package.json', 'utf8'),
);
/** The rules of a style that name a color of the theme. */
const rulesWith = (style: string, color: string) =>
  style
    .split('\n')
    .filter((rule) => rule.includes(`var(${color})`))
    .map((rule) => rule.slice(0, rule.indexOf(' {')));

describe('the color of the product in the pages', () => {
  it('is a color of the theme that begins as the strongest shade of the palette', () => {
    const { dark, highContrast, highContrastLight, light } = PALETTE;
    const [accent] = contributes.colors.filter(({ id }) => id === ACCENT_COLOR);
    expect(accent?.defaults).toEqual({
      dark: dark.shades[0],
      light: light.shades[0],
      highContrast: highContrast.shades[0],
      highContrastLight: highContrastLight.shades[0],
    });
  });

  it('tells where the user is and what is new, and nothing else', () => {
    const accent = '--vscode-plumbline-accent';
    expect(rulesWith(REVIEW_STYLE, accent)).toEqual([
      ...['.branch', '.ref.here', '@keyframes arrive', '.commit.picked'],
    ]);
    expect(rulesWith(GRAPH_STYLE, accent)).toEqual(['.waits::after']);
    const focus = rulesWith(REVIEW_STYLE, '--vscode-focusBorder');
    expect(focus.filter((rule) => !/:(focus|hover)/.test(rule))).toEqual([]);
  });
});
