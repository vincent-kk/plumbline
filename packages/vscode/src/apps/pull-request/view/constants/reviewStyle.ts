import { FILE_KINDS } from '#vscode/tools/commit-facts';
import {
  ACCENT_STYLE,
  colorRules,
  COUNTS_STYLE,
  ICON_SHIFT_STYLE,
  TURNING_STYLE,
} from '#vscode/tools/page-kit';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import { piece } from '@plumbline/core/tools/safe-text';
import { ARRIVAL_MS } from './arrival';
import { ROW_HEIGHT } from './sizes';

/** A file of another type is a modified one to git. */
const LETTERS = { ...FILE_KINDS, T: FILE_KINDS.M };

/** The look of the reviewer. Every color and font is the theme's own but for `ACCENT_STYLE`, the color of the product, and the parts are those of `Commit Details`. */
export const REVIEW_STYLE = piece`
html, body { height: 100%; }
body { margin: 0; padding: 0; overflow: hidden; background: var(--vscode-sideBar-background); color: var(--vscode-foreground); font: var(--vscode-font-size)/1.5 var(--vscode-font-family); --edge: var(--vscode-widget-border, var(--vscode-contrastBorder, transparent)); }
main { height: 100%; display: flex; flex-direction: column; }
p, h1, h2, ul { margin: 0; }
h1 { font-size: 1.1em; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
h1 .quiet { font-weight: 400; }
button { all: unset; box-sizing: border-box; cursor: pointer; }
button:focus-visible, .place:focus-visible, .row:focus-visible, select:focus-visible, textarea:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
.codicon { flex: none; display: inline-block; width: 16px; font: 16px/1 codicon; text-align: center; -webkit-font-smoothing: antialiased; user-select: none; }
.quiet { color: var(--vscode-descriptionForeground); }
.cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.across { display: flex; align-items: center; gap: 6px; min-width: 0; }
.end { margin-left: auto; flex: none; display: inline-flex; gap: 4px; }
.grow { flex: 1; }
.link { color: var(--vscode-textLink-foreground); }
.link:hover { text-decoration: underline; }
.good { color: var(--vscode-testing-iconPassed); }
.bad { color: var(--vscode-errorForeground); }
.wait { color: var(--vscode-editorWarning-foreground); }
${colorRules(PULL_TEXT.states)}${TURNING_STYLE}${ICON_SHIFT_STYLE}${COUNTS_STYLE}.states { display: flex; flex-wrap: wrap; gap: 2px 12px; }
.said { display: inline-flex; align-items: center; gap: 4px; }
header { flex: none; display: grid; gap: 4px; padding: 6px 12px 10px; border-bottom: 1px solid var(--edge); }
header.renewing { border-bottom-style: dashed; border-bottom-color: var(--vscode-progressBar-background); }
.told { display: flex; flex-wrap: wrap; align-items: start; gap: 4px 8px; padding: 6px 8px; margin: 4px 0; border: 1px solid var(--edge); border-radius: 4px; overflow-wrap: anywhere; }
.told .grow { min-width: 60%; white-space: pre-line; }
.told .codicon { margin-top: 2px; }
footer > .told { margin: 0; max-height: 12em; overflow: hidden auto; }
.list > .told, .files > .told { margin: 8px 12px; }
.branch { display: grid; gap: 4px; margin: 2px 0; padding: 4px 3px 4px 6px; border: 1px solid var(--vscode-contrastBorder, transparent); border-left: 3px solid ${ACCENT_STYLE}; border-radius: 4px; background: color-mix(in srgb, ${ACCENT_STYLE} 14%, transparent); }
.branch > .across { flex-wrap: wrap; justify-content: space-between; gap: 4px; }
.branch .place { flex: 0 1 auto; display: inline-flex; align-items: center; gap: 4px; min-width: 0; min-height: 22px; }
.branch .plain { min-height: 22px; box-sizing: border-box; }
.branch > .across > .plain:last-child:not(:first-child) { margin: 0; padding: 1px; min-width: 0; max-width: 100%; }
.branch > .busy { flex-wrap: nowrap; align-items: start; }
.branch > .busy > .place { flex-wrap: wrap; }
.branch > .across.busy > .plain { flex: none; }
.ref { --line: var(--vscode-foreground); flex: 0 1 auto; min-width: 32px; display: inline-flex; align-items: center; gap: 4px; height: 18px; line-height: 18px; padding: 0 5px; border-radius: 4px; box-sizing: border-box; border: 1px solid color-mix(in srgb, var(--line) 35%, transparent); background: color-mix(in srgb, var(--line) 10%, var(--vscode-sideBar-background)); }
.ref.here { --line: ${ACCENT_STYLE}; border-color: color-mix(in srgb, var(--line) 65%, transparent); background: color-mix(in srgb, var(--line) 22%, var(--vscode-sideBar-background)); }
body.vscode-high-contrast .ref { border-color: var(--line); background: var(--vscode-sideBar-background); }
.ref .codicon { width: 13px; font-size: 13px; }
.branch .told { border: none; padding: 2px 4px 2px 0; margin: 0; }
.arrived { animation: arrive ${ARRIVAL_MS}ms ease-out; }
@keyframes arrive { from, 25% { background: color-mix(in srgb, ${ACCENT_STYLE} 45%, transparent); } }
@media (prefers-reduced-motion: reduce) { .arrived { animation: none; } }
body.vscode-reduce-motion .arrived { animation: none; }
.heard { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.plain { display: inline-flex; align-items: center; gap: 4px; padding: 2px 4px; margin-left: -4px; border-radius: 4px; }
.plain:hover { background: var(--vscode-toolbar-hoverBackground); }
.across > .plain:last-child:not(:first-child), .across > select { margin-left: auto; }
.back { color: var(--vscode-textLink-foreground); }
select { font: inherit; color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border: 1px solid var(--vscode-dropdown-border, var(--edge)); border-radius: 4px; padding: 1px 4px; }
.segments { display: flex; border: 1px solid var(--edge); border-radius: 5px; overflow: hidden; margin-top: 2px; }
.segments button { flex: 1; padding: 2px 6px; text-align: center; white-space: nowrap; }
.segments button + button { border-left: 1px solid var(--edge); }
.segments button:hover { background: var(--vscode-toolbar-hoverBackground); }
.segments button[aria-checked=true] { background: var(--vscode-inputOption-activeBackground); color: var(--vscode-inputOption-activeForeground); font-weight: 600; box-shadow: inset 0 0 0 1px var(--vscode-inputOption-activeBorder, transparent); }
.number { margin-left: 5px; font-variant-numeric: tabular-nums; }
.scroll { flex: 1; min-height: 0; overflow: hidden auto; }
.row { box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; }
.row:hover { background: var(--vscode-list-hoverBackground); }
.row.picked { background: var(--vscode-list-inactiveSelectionBackground); }
.row:focus { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); outline: none; }
.row:focus .quiet { color: inherit; }
.pull { padding: 6px 12px; align-items: start; border-bottom: 1px solid var(--edge); }
.pull > .codicon { margin-top: 2px; }
.two { flex: 1; min-width: 0; display: grid; }
.title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; line-height: 1.4; }
.marks { gap: 4px; }
.mark { display: inline-block; width: 16px; height: 16px; }
.more { display: block; padding: 8px 12px; }
.where { min-width: 0; }
.tag { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 0 5px; border-radius: 8px; font-size: .85em; line-height: 16px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
.tag.others { background: none; color: inherit; box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 40%, transparent); }
.tag .codicon { font-size: 11px; width: 11px; }
.tag.warn { background: none; color: var(--vscode-editorWarning-foreground); box-shadow: inset 0 0 0 1px currentColor; }
.list { flex: 0 1000 auto; min-height: 60px; }
.list:has(+ .hint) { flex: 1; }
.hint { flex: none; border-top: 1px solid var(--edge); }
.sash { flex: none; height: 7px; margin: -3px 0; z-index: 2; cursor: row-resize; }
.sash:hover, .sash.held { background: linear-gradient(var(--vscode-sash-hoverBorder), var(--vscode-sash-hoverBorder)) center / 100% 3px no-repeat; }
.sash:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -2px; }
.preview { flex: 1 1 var(--preview, 45%); min-height: 0; box-sizing: border-box; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px 12px; border-top: 1px solid var(--edge); background: var(--vscode-editorWidget-background, transparent); }
.empty { padding: 16px 12px; }
.body { box-sizing: border-box; padding: 2px 12px 6px 28px; overflow-wrap: anywhere; }
.body :is(h2, h3) { margin: 8px 0 2px; font-size: 1em; font-weight: 600; }
.body > :is(h2, h3):first-child { margin-top: 0; }
.body :is(ul, ol) { margin: 0; padding-left: 16px; }
.body :is(p, pre, blockquote, table) + p { margin-top: 6px; }
.body blockquote { margin: 4px 0; padding-left: 8px; border-left: 3px solid var(--edge); }
.body pre { margin: 4px 0; padding: 6px 8px; overflow-x: auto; border-radius: 3px; background: var(--vscode-textCodeBlock-background); }
.body pre code { padding: 0; background: none; white-space: pre; }
.body table { border-collapse: collapse; }
.body :is(th, td) { padding: 1px 6px; border: 1px solid var(--edge); text-align: start; }
.body summary { cursor: pointer; }
.picture { display: inline-flex; align-items: center; gap: 4px; }
.body code { font-family: var(--vscode-editor-font-family); background: var(--vscode-textCodeBlock-background); padding: 0 3px; border-radius: 3px; }
.preview > :not(.body) { flex: none; }
.scrolls { overflow: hidden auto; }
.scrolls:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
.scrolls.goes-on { mask-image: linear-gradient(#000 calc(100% - 3em), transparent); }
.body.rest { flex: 1; min-height: 0; margin: 0 -12px; padding: 0 12px; }
.parts { display: flex; flex-direction: column; }
.parts > * { flex: none; }
.parts > .part { flex: 0 1 auto; min-height: 54px; }
.parts:has(> .files) > .body { max-height: var(--description, 11em); }
.parts:has(> .files) > .commits { max-height: var(--commits, 132px); }
.parts:not(:has(> .files)) > .body { flex-shrink: 1000; }
.files { flex: 1 0 0; min-height: 96px; overflow: hidden auto; }
.changes { border-top: 1px solid var(--edge); }
.section { width: 100%; display: flex; align-items: center; gap: 4px; padding: 4px 12px 4px 8px; font-weight: 600; }
.section .end { font-weight: 400; color: var(--vscode-descriptionForeground); font-variant-numeric: tabular-nums; }
.section:hover { background: var(--vscode-list-hoverBackground); }
.progress { height: 3px; margin: 0 12px; border-radius: 2px; background: color-mix(in srgb, var(--vscode-foreground) 15%, transparent); overflow: hidden; }
.progress::before { content: ""; display: block; width: var(--part); height: 100%; background: var(--vscode-progressBar-background); }
.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 7px 12px 7px; border-bottom: 1px solid var(--edge); }
.chip { display: inline-flex; align-items: center; gap: 3px; padding: 0 6px; font-size: .92em; line-height: 20px; border-radius: 11px; border: 1px solid var(--vscode-contrastBorder, color-mix(in srgb, var(--vscode-foreground) 28%, transparent)); color: var(--vscode-foreground); }
.chip:hover { background: var(--vscode-toolbar-hoverBackground); }
.chip[aria-pressed=true] { background: var(--vscode-inputOption-activeBackground); color: var(--vscode-inputOption-activeForeground); border-color: var(--vscode-inputOption-activeBorder, transparent); font-weight: 600; }
.chip .codicon { font-size: 13px; width: 13px; }
.chip .number { margin-left: 0; }
.tree, .space { position: relative; }
.file, .folder, .commit { position: absolute; left: 0; height: ${ROW_HEIGHT}px; }
.file, .folder { contain: content; padding: 0 12px 0 calc(12px + var(--depth, 0) * 8px); }
.folder { padding-left: calc(8px + var(--depth, 0) * 8px); gap: 4px; }
.file::before, .folder::before { content: ""; position: absolute; top: 0; bottom: 0; left: 8px; width: calc(var(--depth, 0) * 8px); background: repeating-linear-gradient(90deg, transparent 0 7px, var(--vscode-tree-indentGuidesStroke, transparent) 7px 8px); opacity: .5; }
.commits { box-sizing: border-box; overflow: hidden auto; padding-bottom: 6px; }
.commit { padding: 0 12px 0 20px; }
.commit.picked { font-weight: 600; box-shadow: inset 2px 0 ${ACCENT_STYLE}; }
.commit .end { font-weight: 400; }
.what { flex: none; }
.about { font-weight: 400; color: var(--vscode-descriptionForeground); }
.steps { flex: none; display: inline-flex; padding-right: 8px; }
.steps .plain { margin: 0; padding: 2px; }
.steps .plain:disabled, .plain[aria-disabled='true'] { opacity: .4; cursor: default; background: none; }
.changes .across { gap: 0; }
.changes .across > .section { flex: 1; width: 0; padding-right: 6px; }
.changes .section .about { flex-shrink: 1000; }
.of { padding: 0 12px 2px 28px; }
.changes .section { overflow: hidden; }
@media (max-width: 220px) { .changes .section { gap: 2px; padding-right: 4px; } .segments button { padding: 2px; } .segments .number { display: none; } }
.waits { display: grid; min-width: 0; line-height: 1.35; }
.waits .cut::first-letter { text-transform: uppercase; }
.letter { flex: none; width: 12px; font-weight: 600; text-align: center; }
${colorRules(LETTERS, (kind) => piece`.letter${kind}`)}.name { flex: 0 1 auto; }
.place { font-size: .9em; }
.folder > .cut { flex: 0 1 auto; }
.place { flex: 1; }
.file .line-counts { margin-left: auto; font-size: .9em; }
.file.read:not(:focus) .name { color: var(--vscode-descriptionForeground); }
.row:focus :is(.letter, .plus, .minus, .tag.warn) { color: inherit; }
.box { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 3px; border: 1px solid var(--vscode-checkbox-border, currentColor); background: var(--vscode-checkbox-background); color: var(--vscode-checkbox-foreground); box-sizing: border-box; margin: 4px 0 4px 4px; }
.box:is(.on, .mixed) { background: var(--vscode-checkbox-selectBackground, var(--vscode-checkbox-background)); border-color: var(--vscode-checkbox-selectBorder, var(--vscode-checkbox-border, currentColor)); }
.box .some { width: 8px; height: 2px; border-radius: 1px; background: currentColor; }
.box.unknown { border-style: dashed; }
.file.still { cursor: default; }
.box:hover { border-color: var(--vscode-focusBorder); }
.box .codicon { font-size: 13px; width: 13px; }
.hidden { display: flex; gap: 8px; padding: 6px 12px 2px 28px; }
footer { flex: none; display: grid; gap: 8px; padding: 8px 12px; border-top: 1px solid var(--edge); background: var(--vscode-editorWidget-background, transparent); }
.act { padding: 3px 12px; border-radius: 4px; text-align: center; white-space: nowrap; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-button-secondaryBorder, var(--vscode-contrastBorder, transparent)); }
.act.ready { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-border, var(--vscode-contrastBorder, transparent)); }
.act:is(:disabled, [aria-disabled='true']) { opacity: .5; cursor: default; }
.act.wide { width: 100%; }
.acts { flex-wrap: wrap; }
.verdicts { display: grid; gap: 2px; }
.verdicts label { display: flex; align-items: start; gap: 6px; }
.says { display: flex; flex-wrap: wrap; gap: 0 6px; min-width: 0; line-height: 1.4; }
.verdicts label.off { opacity: .55; }
.verdicts input { flex: none; margin: 3px 0 0; accent-color: var(--vscode-button-background); }
textarea { box-sizing: border-box; width: 100%; min-height: 56px; resize: vertical; padding: 4px 6px; font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--edge)); border-radius: 4px; }
`;
