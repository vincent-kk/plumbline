import { piece } from '@plumbline/core/tools/safe-text';

/** The look of the list of branches below its button. It is a menu of the page, with a field above. */
export const BRANCH_LIST_STYLE = piece`
.branches { position: fixed; z-index: 5; box-sizing: border-box; display: flex; flex-direction: column; width: min(340px, 100vw - 8px); border-radius: 6px; background: var(--vscode-menu-background); color: var(--vscode-menu-foreground); border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, var(--vscode-contrastBorder, transparent))); box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
.branches .look { flex: none; display: flex; align-items: center; gap: 6px; height: 26px; margin: 6px 6px 2px; padding: 0 6px; border: 1px solid var(--vscode-input-border, var(--vscode-contrastBorder, transparent)); border-radius: 4px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); }
.branches .look:focus-within { border-color: var(--vscode-focusBorder); }
.branches .look input { flex: 1; min-width: 0; margin: 0; padding: 0; border: 0; background: none; outline: none; }
.branches .look input::placeholder { color: var(--vscode-input-placeholderForeground); }
.branches .look .codicon { opacity: 0.7; }
.branches .choices { flex: 1; min-height: 0; overflow: hidden auto; padding: 4px; }
.branches .choices > div:not([hidden]) ~ div { margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--vscode-menu-separatorBackground, var(--vscode-contrastBorder)); }
.choice { display: flex; align-items: center; gap: 6px; box-sizing: border-box; height: 24px; margin-bottom: 1px; padding: 0 8px 0 6px; border-radius: 4px; cursor: pointer; content-visibility: auto; contain-intrinsic-height: 24px; }
.choice .codicon { flex: none; width: 16px; }
.choice > .codicon:first-child { visibility: hidden; }
.choice[aria-selected=true] > .codicon:first-child { visibility: visible; }
.choice[aria-selected=true] { background: color-mix(in srgb, var(--vscode-menu-foreground) 10%, transparent); }
.choice .name { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.choice .on { flex: none; max-width: 40%; display: inline-flex; align-items: center; gap: 3px; opacity: 0.75; }
.choice .on > span:not(.codicon) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.choice .is { flex: none; margin-left: auto; padding-left: 8px; opacity: 0.75; }
.choice:hover, .choice.active { background: var(--vscode-menu-selectionBackground); color: var(--vscode-menu-selectionForeground); outline: 1px dashed var(--vscode-menu-selectionBorder, transparent); outline-offset: -1px; }
.choice.active { outline: 1px solid var(--vscode-menu-selectionBorder, var(--vscode-focusBorder)); }
.branches .none { margin: 0; padding: 2px 8px 8px; opacity: 0.75; overflow-wrap: anywhere; line-height: 1.4; }
`;
