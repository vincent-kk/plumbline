import { piece } from '@plumbline/core/tools/safe-text';

/**
 * Turns the icon of what is on its way, unless the user wants less motion: the system says it in one way, and the setting
 * `workbench.reduceMotion` in the other. An icon that turns itself has the class `turns`. It stands at the top of a style,
 * where its frames and `body` count.
 */
export const TURNING_STYLE = piece`.codicon-loading, .turns { animation: turn 1.5s steps(30) infinite; }
@keyframes turn { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .codicon-loading, .turns { animation: none; } }
body.vscode-reduce-motion :is(.codicon-loading, .turns) { animation: none; }
`;
