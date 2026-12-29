import * as vscode from 'vscode';
import { PALETTE } from '#vscode/tools/palette';
import { bandImage } from './bandImage';

const { ColorThemeKind } = vscode;
const COLORS_BY_KIND = {
  [ColorThemeKind.Light]: PALETTE.light,
  [ColorThemeKind.Dark]: PALETTE.dark,
  [ColorThemeKind.HighContrast]: PALETTE.highContrast,
  [ColorThemeKind.HighContrastLight]: PALETTE.highContrastLight,
};

/**
 * A decoration type that draws one band beside lines and on the scroll bar. It covers whole
 * lines, else a wrapped line has a band beside its first row only.
 */
const bandType = (color: string, isBroken: boolean) =>
  vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    gutterIconPath: vscode.Uri.parse(bandImage(color, isBroken)),
    gutterIconSize: '100% 100%',
    overviewRulerColor: color,
    overviewRulerLane: vscode.OverviewRulerLane.Right,
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });

/**
 * Creates the decoration types of the bands of whole-file blame.
 * @param kind - The kind of the present theme; its colors are fixed in the types.
 * @returns The types of the age bands, newest first, then the one of uncommitted lines. The
 *   caller disposes them.
 */
export function createBandTypes(
  kind: vscode.ColorThemeKind,
): vscode.TextEditorDecorationType[] {
  const { apart, shades } = COLORS_BY_KIND[kind];
  return [
    ...shades.map((color) => bandType(color, false)),
    bandType(apart, true),
  ];
}
