import { REVISION_TEXT } from '#vscode/tools/revisions/constants/presentation';

const { of, separator, to } = REVISION_TEXT.page;
/** What `pageTitle` puts behind the first word. */
const PAGE = new RegExp(
  `^(\\S+)${separator}[\\d,]+(?:${to}[\\d,]+)? ${of} [\\d,]+(?:${separator.trimEnd()}(?= ))?`,
);

/**
 * Gives the title that a tab would have with all files, by which every tab of a comparison is known, whichever files it has.
 * @param label - The name of a tab; one that tells of no page stays as it is.
 */
export const wholeTitle = (label: string): string => label.replace(PAGE, '$1');
