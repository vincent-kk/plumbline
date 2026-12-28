import * as fs from 'node:fs';
import * as path from 'node:path';
import { VSCODE_COMMIT, WEB_FOLDER } from '../paths.mjs';

/** The kinds of themes as a scene names them, by the names that VS Code has for them. */
const KINDS = {
  'vs-dark': 'dark',
  vs: 'light',
  'hc-black': 'highContrast',
  'hc-light': 'highContrastLight',
};

/**
 * Gives the kind of each theme in the web build by its id. VS Code shows its own default for any other id.
 * @returns A map from the id to `dark`, `light`, `highContrast` or `highContrastLight`.
 */
export function themeKinds() {
  const manifest = path.join(
    WEB_FOLDER,
    `vscode-web-stable-${VSCODE_COMMIT}`,
    'extensions/theme-defaults/package.json',
  );
  const { contributes } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  return new Map(
    contributes.themes.map(({ id, uiTheme }) => [id, KINDS[uiTheme]]),
  );
}
