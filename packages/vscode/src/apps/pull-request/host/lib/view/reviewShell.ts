import { OWN_ICONS_STYLE } from '#vscode/tools/page-kit';
import {
  contentPolicy,
  escapeHtml,
  nameToken,
  piece,
  styleAddress,
  type Html,
  type PolicyPlaces,
} from '@plumbline/core/tools/safe-text';
import { REVIEW_TEXT } from '../../constants/presentation';

/** What the empty page of the reviewer loads. */
export interface ReviewShellPlaces extends PolicyPlaces {
  readonly scriptAddress: string;
  readonly fontAddress: string;
  /** That of the font of our own icons. */
  readonly ownFontAddress: string;
  /** What the page looks like. */
  readonly style?: Html | undefined;
}

/** Draws the page without its content: its own script draws that from what the host says. */
export function reviewShell(places: ReviewShellPlaces): Html {
  const nonce = nameToken(places.nonce);
  return piece`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${contentPolicy(places)}">
<title>${escapeHtml(REVIEW_TEXT.title)}</title>
<style nonce="${nonce}">@font-face { font-family: codicon; src: url("${styleAddress(places.fontAddress)}") format("truetype"); }
@font-face { font-family: codicon; src: url("${styleAddress(places.ownFontAddress)}") format("truetype"); ${OWN_ICONS_STYLE} }
${places.style ?? piece``}</style>
</head>
<body>
<main id="review"></main>
<script nonce="${nonce}" src="${escapeHtml(places.scriptAddress)}"></script>
</body>
</html>`;
}
