import {
  ACCENT_STYLE,
  COUNTS_STYLE,
  ICON_SHIFT_STYLE,
  TURNING_STYLE,
} from '#vscode/tools/page-kit';
import { piece } from '@plumbline/core/tools/safe-text';
import { PAGE_STYLE } from '#vscode/features/commit-details/piece';
import { BRANCH_LIST_STYLE } from './branchListStyle';
import { NARROW_LIST } from './sizes';
import { LIST_STYLE } from './listStyle';

/** The look of the page, for the one style of its shell, and of the piece of `Commit Details` in it. Every color and font is the theme's own but for the color of the product; a row is as high as in a list. */
export const GRAPH_STYLE = piece`${LIST_STYLE}
html, body { height: 100%; }
[hidden] { display: none !important; }
body { --raised: color-mix(in srgb, var(--vscode-foreground) 6%, var(--vscode-editor-background)); --edge: var(--vscode-contrastBorder, color-mix(in srgb, var(--vscode-foreground) 18%, transparent)); }
body.vscode-high-contrast { --raised: var(--vscode-editor-background); }
body.vscode-dark, body.vscode-high-contrast:not(.vscode-high-contrast-light) { color-scheme: dark; }
.progress { height: 2px; overflow: hidden; }
.progress::before { content: ""; display: block; width: 30%; height: 100%; background: var(--vscode-progressBar-background); animation: pass 2s linear infinite; }
@keyframes pass { from { margin-left: -30%; } to { margin-left: 100%; } }
@media (prefers-reduced-motion: reduce) { .progress::before { width: 100%; animation: none; } }
.empty { margin: 0; padding: 24px 12px; color: var(--vscode-descriptionForeground); }
body { margin: 0; padding: 0; background: var(--vscode-editor-background); color: var(--vscode-foreground); font: var(--vscode-font-size)/var(--row) var(--vscode-font-family); overflow: hidden; }
#graph { height: 100%; display: flex; flex-direction: column; container-type: inline-size; }
button, input { font: inherit; color: inherit; }
button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 6px; border-radius: 4px; cursor: pointer; white-space: nowrap; }
button:disabled { cursor: default; }
button:enabled:hover { background: var(--vscode-toolbar-hoverBackground); outline: 1px dashed var(--vscode-toolbar-hoverOutline, transparent); }
button:focus-visible, .rows:focus-visible, input:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
.bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; padding: 5px 10px; border-bottom: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder, transparent)); }
.bar .tools { display: flex; align-items: center; gap: 4px; margin-left: auto; }
.bar .does { display: none; }
@container (min-width: 1000px) {
  .bar .does { display: inline; }
}
.bar .edge { width: 1px; height: 16px; margin: 0 4px; background: var(--vscode-panel-border, var(--vscode-contrastBorder)); }
.toggle[aria-pressed=true] { background: var(--vscode-inputOption-activeBackground); color: var(--vscode-inputOption-activeForeground); outline: 1px solid var(--vscode-inputOption-activeBorder, transparent); outline-offset: -1px; }
.waits { position: relative; }
.waits::after { content: ""; position: absolute; left: 17px; top: 3px; width: 6px; height: 6px; border-radius: 50%; background: ${ACCENT_STYLE}; box-shadow: 0 0 0 1px var(--vscode-contrastBorder, var(--vscode-editor-background)); }
.find { position: absolute; z-index: 3; top: 100%; right: 18px; box-sizing: border-box; display: flex; align-items: center; gap: 2px; width: 440px; max-width: calc(100% - 24px); height: 34px; padding: 0 4px; background: var(--vscode-editorWidget-background); color: var(--vscode-editorWidget-foreground, var(--vscode-foreground)); border: 1px solid var(--vscode-editorWidget-border, var(--vscode-widget-border, var(--vscode-contrastBorder, transparent))); border-top: 0; border-radius: 0 0 4px 4px; box-shadow: 0 0 8px 2px var(--vscode-widget-shadow, transparent); }
.find .words { flex: 1; min-width: 0; display: flex; align-items: center; height: 24px; box-sizing: border-box; border: 1px solid var(--vscode-input-border, var(--vscode-contrastBorder, transparent)); border-radius: 4px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); }
.find .words:focus-within { border-color: var(--vscode-focusBorder); }
.find input { flex: 1; width: 0; min-width: 48px; border: 0; background: none; outline: none; padding: 0 6px; }
.find input::placeholder { color: var(--vscode-input-placeholderForeground); }
.find button { flex: none; padding: 0 3px; }
.find .words button { height: 20px; padding: 0 2px; margin-right: 2px; }
.find .told { flex: none; display: flex; align-items: center; width: 104px; padding: 0 4px; box-sizing: border-box; }
.glass { flex: none; display: inline-flex; }
.find output { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.details { position: absolute; z-index: 0; left: 0; right: 0; box-sizing: border-box; padding-left: var(--graph); display: grid; grid-template: minmax(0, 1fr) / minmax(0, 3fr) minmax(0, 2fr) auto; background: var(--raised); color: var(--vscode-foreground); line-height: 1.5; border: 0 solid var(--edge); border-bottom-width: 1px; }
body.vscode-high-contrast .details { border-width: 1px; }
.details > div { overflow: auto; min-height: 0; }
.details .compared { display: block; }
.compared h2 { margin: 0 0 6px; font-size: 1em; font-weight: 600; }
.compared p { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.compared b { font-family: var(--vscode-editor-font-family); font-weight: 400; color: var(--vscode-descriptionForeground); }
.details .note { margin: 0; padding: 0 8px; color: var(--vscode-descriptionForeground); }
.details .piece main { gap: 5px; padding: 6px 12px; }
.details .piece :is(a, .link, .tool, .chip):hover { color: inherit; }
.details .piece .pulls { gap: 4px; padding-top: 6px; }
.details .side { display: flex; flex-direction: column; align-items: center; gap: 2px; margin: 6px 6px 0 2px; }
.details .side button { padding: 0 4px; }
.details .side [hidden] { display: none; }
.files { padding: 8px 6px 8px 0; }
.details .files { padding-top: 8px; border-left: 1px solid var(--edge); }
.details .piece .body.folded { -webkit-line-clamp: var(--lines); }
@container (max-width: ${NARROW_LIST}px) {
  .details { grid-template: fit-content(calc(100% - 74px)) minmax(0, 1fr) / minmax(0, 1fr) auto; }
  .details .side { grid-area: 1 / 2; }
  .details .files { grid-area: 2 / 1 / auto / -1; border-left: 0; border-top: 1px solid var(--edge); }
}
.folder, .file { display: flex; align-items: center; width: 100%; height: 22px; gap: 6px; padding-right: 8px; }
.folder { gap: 2px; color: var(--vscode-descriptionForeground); }
.file .place { flex: 0 1000 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.file .line-counts { margin-left: 2px; }
.file .codicon, .folder .codicon + .codicon { color: var(--vscode-descriptionForeground); }
.folder .codicon + .codicon { margin-right: 4px; }
.folder .name, .file .name { flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; }
.file .quiet { color: var(--vscode-descriptionForeground); }
.file .letter { margin-left: auto; font-weight: 600; }
.dragging, .dragging .row { cursor: grabbing; user-select: none; }
.drop { position: absolute; z-index: 3; left: 0; right: 0; pointer-events: none; box-sizing: border-box; }
.drop.onto { height: var(--row); border: 2px solid var(--vscode-focusBorder); border-radius: 4px; background: var(--vscode-list-dropBackground); opacity: 0.9; }
.drop.between { height: 0; border-top: 2px solid var(--vscode-focusBorder); margin-top: -1px; }
.drop.between::before { content: ""; position: absolute; left: 0; top: -5px; width: 8px; height: 8px; border-radius: 50%; background: var(--vscode-focusBorder); }
.hint, .menu { position: fixed; z-index: 5; background: var(--vscode-menu-background); color: var(--vscode-menu-foreground); border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, var(--vscode-contrastBorder, transparent))); box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
.hint { display: flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 4px; pointer-events: none; }
.hint { max-width: 420px; }
.hint b { display: inline-block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; font-weight: 600; }
.menu { min-width: 220px; max-width: min(420px, 100vw - 8px); max-height: 80vh; overflow: auto; padding: 4px; border-radius: 6px; outline: none; }
.menu button { display: flex; width: 100%; gap: 8px; border-radius: 4px; }
.menu button .codicon:first-child { width: 16px; }
.menu .name { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.menu button:hover, .menu button:focus { background: var(--vscode-menu-selectionBackground); color: var(--vscode-menu-selectionForeground); outline: 1px solid var(--vscode-menu-selectionBorder, transparent); outline-offset: -1px; }
.menu .note { margin: 0; padding: 2px 6px 4px 30px; max-width: 260px; line-height: 1.4; color: var(--vscode-descriptionForeground); white-space: normal; }
.menu hr { border: 0; border-top: 1px solid var(--vscode-menu-separatorBackground, var(--vscode-contrastBorder)); margin: 4px; }
${BRANCH_LIST_STYLE}.notices { flex: none; }
.notice { display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 2px 10px; border-bottom: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder, transparent)); }
.notice .text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.notice.done > .codicon { color: var(--vscode-foreground); }
.notice.attention > .codicon { color: var(--vscode-editorWarning-foreground); }
.notice.failed > .codicon { color: var(--vscode-errorForeground); }
${TURNING_STYLE}${ICON_SHIFT_STYLE}${COUNTS_STYLE}.runs { animation: come 1ms 1s backwards; }
@keyframes come { from { visibility: hidden; } }
.run { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.run .text { overflow: hidden; text-overflow: ellipsis; }
.run .act { flex: none; height: 20px; padding: 0 8px; }
.unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.act { padding: 0 10px; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-button-secondaryBorder, var(--vscode-contrastBorder, transparent)); }
.act:hover { background: var(--vscode-button-secondaryHoverBackground); }
.act.ready { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-border, var(--vscode-contrastBorder, transparent)); }
.act.ready:hover { background: var(--vscode-button-hoverBackground); }
.act:disabled, .dims:disabled, .bar > .toggle:disabled, .menu button[aria-disabled=true] { opacity: 0.5; cursor: default; }
dialog { box-sizing: border-box; width: min(480px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; margin: auto; padding: 16px; line-height: 1.5; background: var(--vscode-editor-background); color: var(--vscode-foreground); border: 1px solid var(--vscode-widget-border, var(--vscode-contrastBorder, transparent)); border-radius: 8px; box-shadow: 0 4px 16px var(--vscode-widget-shadow, transparent); }
dialog::backdrop { background: rgb(0 0 0 / 40%); }
dialog h2 { margin: 0 0 8px; font-size: 1.15em; font-weight: 600; overflow-wrap: anywhere; }
dialog p { margin: 0 0 4px; overflow-wrap: anywhere; }
.modes { display: flex; flex-wrap: wrap; gap: 0 16px; margin-bottom: 12px; }
.modes .option { margin-top: 0; }
input::selection, textarea::selection { background: var(--vscode-editor-selectionBackground); color: var(--vscode-editor-selectionForeground, inherit); }
.problem { display: flex; align-items: center; gap: 6px; }
dialog .problem { margin-top: 8px; }
dialog .problem:empty { display: none; }
.problem .codicon { color: var(--vscode-errorForeground); }
.option { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.option input { margin: 0; width: 16px; height: 16px; accent-color: var(--vscode-button-background); }
.waiting .option, .waiting .field, .waiting .act:disabled { opacity: 0.5; transition: opacity 0s 0.2s; }
.field { display: block; margin-top: 12px; }
.field input, .field textarea { display: block; box-sizing: border-box; width: 100%; margin-top: 4px; padding: 4px 6px; font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--vscode-widget-border, var(--vscode-contrastBorder, transparent))); border-radius: 4px; }
.field textarea { min-height: 110px; resize: vertical; }
.buttons { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

.piece { ${PAGE_STYLE} }
.details .A { color: color-mix(in srgb, var(--vscode-gitDecoration-addedResourceForeground) 88%, var(--vscode-foreground)); }
.details .M { color: color-mix(in srgb, var(--vscode-gitDecoration-modifiedResourceForeground) 88%, var(--vscode-foreground)); }
.details .R { color: color-mix(in srgb, var(--vscode-gitDecoration-renamedResourceForeground) 88%, var(--vscode-foreground)); }
.details .D { color: color-mix(in srgb, var(--vscode-gitDecoration-deletedResourceForeground) 88%, var(--vscode-foreground)); }
.details :is(.folder, .file):hover, .details :is(.folder, .file):hover * { color: inherit; }
`;
