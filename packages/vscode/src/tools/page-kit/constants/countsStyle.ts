import { piece } from '@plumbline/core/tools/safe-text';

/**
 * The look of `lineCounts`. Its class is none of those of `Commit Details`, whose piece stands in the graph too. A part of the color of
 * texts makes the numbers stand out more from the ground in every theme that VS Code comes with; the color for a removal
 * alone falls to 4.6 to 1 in high contrast.
 */
export const COUNTS_STYLE = piece`.line-counts { flex: none; display: inline-flex; gap: 5px; font-variant-numeric: tabular-nums; }
.plus { color: color-mix(in srgb, var(--vscode-gitDecoration-addedResourceForeground) 88%, var(--vscode-foreground)); }
.minus { color: color-mix(in srgb, var(--vscode-gitDecoration-deletedResourceForeground) 88%, var(--vscode-foreground)); }
`;
