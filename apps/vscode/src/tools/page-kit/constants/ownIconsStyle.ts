import { piece } from '@plumbline/core/tools/safe-text';

/**
 * Ends the rule by which a page loads the font of our own icons. Both fonts have the name `codicon` there, so that an icon is drawn
 * alike whichever of them has it, and this one is asked for its own characters alone. VS Code's font has none of them.
 */
export const OWN_ICONS_STYLE = piece`unicode-range: U+E000-E0FF;`;
