import { PULL_TEXT } from '#vscode/tools/pull-words';
import { piece } from '@plumbline/core/tools/safe-text';
import { FILE_KINDS } from '#vscode/tools/commit-facts';
import { colorRules } from '#vscode/tools/page-kit';

/**
 * The look of `Commit Details`. Every color and font is the theme's own. The page around it turns its icons and puts them in the middle of
 * their lines, by `TURNING_STYLE` and `ICON_SHIFT_STYLE`.
 * An icon has the width of its character before the font has come, or what stands beside it would move then.
 */
export const PAGE_STYLE = piece`
body { margin: 0; padding: 0; background: var(--vscode-sideBar-background); color: var(--vscode-foreground); font: var(--vscode-font-size)/1.5 var(--vscode-font-family); container-type: inline-size; }
main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 4px 12px 12px 20px; }
main:focus { outline: none; }
main > * { min-width: 0; }
p, ul { margin: 0; padding: 0; }
ul { list-style: none; }
a, .link { color: var(--vscode-textLink-foreground); text-decoration: var(--text-link-decoration, none); }
a:hover, .link:hover { color: var(--vscode-textLink-activeForeground); text-decoration: underline; }
button { all: unset; box-sizing: border-box; cursor: pointer; }
a:focus-visible, button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; border-radius: 2px; }
[hidden] { display: none; }
.codicon { flex: none; display: inline-block; width: 1em; font: 16px/1 codicon; text-align: center; -webkit-font-smoothing: antialiased; user-select: none; vertical-align: text-bottom; }
.quiet { color: var(--vscode-descriptionForeground); }
.who { display: flex; flex-wrap: wrap; align-items: center; column-gap: 8px; }
.who img { flex: none; }
.who strong { max-width: calc(100% - 32px); overflow-wrap: anywhere; }
.when, .number { display: inline-flex; align-items: center; gap: 5px; }
.number > span { display: inline-flex; }
.message { overflow-wrap: anywhere; }
.body .new { margin-top: 6px; }
.body.folded { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.body.folded p { display: inline; }
.body.folded p:not(:last-child)::after { content: '\\A'; white-space: pre; }
.tools { display: flex; align-items: center; gap: 4px; }
.tool, .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 4px; border-radius: 4px; color: var(--vscode-textLink-foreground); }
.tool:hover, .chip:hover { background: var(--vscode-toolbar-hoverBackground); outline: 1px dashed var(--vscode-toolbar-hoverOutline, transparent); }
.chip { background: var(--vscode-textCodeBlock-background); padding: 2px 6px; margin-right: 2px; }
.counts { display: flex; gap: 8px; margin-left: auto; }
.pulls { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; border-top: 1px solid var(--vscode-widget-border, var(--vscode-contrastBorder, transparent)); padding-top: 8px; }
.pulls li { display: flex; gap: 6px; }
.mark { display: inline-flex; padding-top: .15em; }
.pull { display: flex; flex-direction: column; min-width: 0; }
.pull.short { flex-flow: row wrap; gap: 0 6px; }
.pull ~ .tool { flex: none; align-self: start; margin-top: .15em; }
.pull + .tool { margin-left: auto; }
.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.help { display: inline-block; }
.pulls .tool { padding: 0 4px; vertical-align: text-bottom; }
.note { display: flex; gap: 6px; align-items: center; }
@container (min-width: 440px) {
  .body.folded { -webkit-line-clamp: 6; }
  .pull { flex-direction: row; gap: 6px; }
  .pull .quiet { flex: none; }
}
${colorRules({ ...PULL_TEXT.states, ...FILE_KINDS })}`;
