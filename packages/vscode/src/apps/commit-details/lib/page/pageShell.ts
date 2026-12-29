import {
  ICON_SHIFT_STYLE,
  OWN_ICONS_STYLE,
  TURNING_STYLE,
} from '#vscode/tools/page-kit';
import {
  contentPolicy,
  nameToken,
  piece,
  styleAddress,
  type Html,
  type PolicyPlaces,
} from '@plumbline/core/tools/safe-text';
import { PAGE_SCRIPT } from '../../constants/pageScript';
import { PAGE_STYLE } from '../../piece/constants/pageStyle';

/** What the empty page of `Commit Details` needs to know. */
export interface ShellPlaces extends PolicyPlaces {
  readonly fontAddress: string;
  /** That of the font of our own icons. */
  readonly ownFontAddress: string;
}

/** Draws the page without its content, which the host sends once the page is ready. */
export function pageShell(places: ShellPlaces): Html {
  const nonce = nameToken(places.nonce);
  return piece`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${contentPolicy(places)}">
<title>Commit Details</title>
<style nonce="${nonce}">@font-face { font-family: codicon; src: url("${styleAddress(places.fontAddress)}") format("truetype"); }
@font-face { font-family: codicon; src: url("${styleAddress(places.ownFontAddress)}") format("truetype"); ${OWN_ICONS_STYLE} }
${TURNING_STYLE}${ICON_SHIFT_STYLE}${PAGE_STYLE}</style>
</head>
<body>
<main id="commit-details" tabindex="-1"></main>
<script nonce="${nonce}">${PAGE_SCRIPT}</script>
</body>
</html>`;
}
