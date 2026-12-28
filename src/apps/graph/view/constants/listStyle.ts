import { colorRules } from '@tools/page-kit';
import { PULL_TEXT } from '@tools/pull-words';
import { piece } from '@tools/safe-text';
import { ROW_HEIGHT } from './sizes';

/**
 * The look of the rows and of the names above them. Every color and font is the theme's own. The
 * author goes first when the list gets narrow, then the date and the id; the pull request stays. Of a row that is too narrow the title gives way
 * first, down to 240 pixels or two fifths of its column, then the names of the references but for the present branch.
 */
export const LIST_STYLE = piece`
:root { --row: ${ROW_HEIGHT}px; --graph: 120px; --date: 172px; --author: 130px; --id: 72px; --pull: 80px; }
.foot { position: absolute; left: var(--graph); margin: 0; padding: 0 6px; color: var(--vscode-descriptionForeground); white-space: nowrap; }
.codicon { flex: none; width: 1em; font: 16px/1 codicon; -webkit-font-smoothing: antialiased; user-select: none; }
.line { display: grid; grid-auto-flow: column; grid-template-columns: var(--graph) minmax(0, 1fr); }
.line > .date { width: var(--date); }
.line > .author { width: var(--author); }
.line > .id { width: var(--id); }
.line > .pr { width: var(--pull); }
.no-date .date, .no-author .author, .no-commit .id, .no-pull .pr { display: none; }
.line > * { box-sizing: border-box; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 6px; }
.head { flex: none; position: relative; overflow: hidden; scrollbar-gutter: stable; color: var(--vscode-descriptionForeground); border-bottom: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder, transparent)); }
.head > * { position: relative; }
.grip { position: absolute; top: 0; bottom: 0; right: 0; width: 6px; padding: 0; cursor: col-resize; }
.grip.start { left: 0; right: auto; }
.grip::before { content: ""; position: absolute; top: 4px; bottom: 4px; right: 0; width: 1px; background: var(--vscode-panel-border, var(--vscode-contrastBorder, transparent)); }
.grip.start::before { left: 0; right: auto; }
.grip:hover, .grip.held { background: var(--vscode-sash-hoverBorder); }
.grip:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
.rows { flex: 1; position: relative; overflow-x: hidden; overflow-y: auto; scrollbar-gutter: stable; outline: none; }
.space { position: relative; }
.space canvas { position: absolute; z-index: 1; left: 0; pointer-events: none; }
.row { position: absolute; left: 0; right: 0; height: var(--row); cursor: default; }
.row:hover { background: var(--vscode-list-hoverBackground); color: var(--vscode-list-hoverForeground); }
.row .quiet { color: var(--vscode-descriptionForeground); }
.row[aria-selected=true] { background: var(--vscode-list-inactiveSelectionBackground); color: var(--vscode-list-inactiveSelectionForeground, inherit); outline: 1px solid var(--vscode-contrastActiveBorder, transparent); outline-offset: -1px; }
.row[aria-selected=true] .quiet, .row[aria-selected=true] .pull, .row[aria-selected=true] .pull .codicon { color: inherit; }
.rows:focus .row[aria-selected=true] { background: var(--vscode-list-activeSelectionBackground); }
.rows:focus .row[aria-selected=true], .rows:focus .row[aria-selected=true] .quiet { color: var(--vscode-list-activeSelectionForeground); }
.row .message { display: flex; align-items: center; gap: 6px; }
.subject { flex: 0 4000 auto; min-width: calc-size(max-content, min(size, 240px, 40%)); overflow: hidden; text-overflow: ellipsis; }
.current .subject { font-weight: 600; }
.row .pull { flex: none; display: inline-flex; align-items: center; gap: 3px; }
.row .pull .codicon { font-size: 14px; }
.row .pull { color: var(--vscode-descriptionForeground); }
${colorRules(PULL_TEXT.states, (state) => piece`.row ${state} .codicon`)}.ref { flex: 0 4 auto; min-width: 32px; max-width: 360px; display: inline-flex; align-items: center; gap: 4px; height: 18px; line-height: 18px; padding: 0 6px; border-radius: 4px; box-sizing: border-box; border: 1px solid var(--vscode-widget-border, var(--vscode-contrastBorder, transparent)); background: var(--vscode-textCodeBlock-background); color: var(--vscode-foreground); }
.ref:not(.now, .more) { border-color: color-mix(in srgb, var(--line, transparent) 65%, transparent); background: color-mix(in srgb, var(--line, transparent) 22%, var(--vscode-editor-background)); }
body.vscode-high-contrast .ref:not(.now, .more) { border-color: var(--line); background: var(--vscode-editor-background); }
.ref .codicon { font-size: 13px; }
.ref > span:not(.codicon) { overflow: hidden; text-overflow: ellipsis; }
.ref .on { flex: none; display: inline-flex; align-items: center; gap: 3px; margin-left: 2px; padding-left: 5px; border-left: 1px solid var(--vscode-contrastBorder, color-mix(in srgb, currentColor 35%, transparent)); }
.ref.now { background: var(--line); color: var(--on-line); border-color: var(--line); font-weight: 600; flex-shrink: 0; max-width: min(360px, 45%); }
.ref.more { flex: none; min-width: 0; cursor: pointer; }
.list { container-type: inline-size; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.row { user-select: none; }
.heads { flex: none; position: relative; }
.over { position: absolute; z-index: 4; inset: 0 0 1px; display: flex; align-items: center; gap: 8px; padding: 0 10px; background: var(--vscode-editor-background); color: var(--vscode-foreground); overflow: hidden; white-space: nowrap; }
.over .codicon-warning { color: var(--vscode-editorWarning-foreground); }
.picks .does { display: inline-flex; gap: 4px; }
.picks button { height: 20px; flex: none; }
.row.apart > :not(:first-child) { opacity: 0.45; }
.row.reached { outline: 1px dashed var(--vscode-focusBorder); outline-offset: -1px; }
.row .pull { cursor: pointer; }
.row .pull:hover { text-decoration: underline; }
.row.found { box-shadow: inset 3px 0 var(--vscode-editorOverviewRuler-findMatchForeground); }
::highlight(found) { background-color: var(--vscode-editor-findMatchHighlightBackground); text-decoration: underline var(--vscode-editor-findMatchHighlightBorder, transparent); }
@container (max-width: 900px) {
.line > .author { display: none; }
}
@container (max-width: 620px) {
.line > .date, .line > .id { display: none; }
}
`;
