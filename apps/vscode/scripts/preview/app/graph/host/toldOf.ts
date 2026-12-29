import type { PageMessage } from '#vscode/features/graph/host';

/** What the product does for a message and the preview does not, after "the product". */
export function toldOf(message: PageMessage): string | undefined {
  switch (message.kind) {
    case 'open-source-control':
      return 'opens the Source Control view';
    case 'optimize':
      return 'writes the index, as the command of this name does';
    case 'open-pull':
      return 'opens the pull request, as its number in a hover does';
    case 'file':
      return `does ${message.act} with ${message.path}`;
    case 'piece-act':
      return `does what ${message.name} of Commit Details does`;
    case 'open-terminal':
      return 'opens a terminal with the command in it';
    default:
      return undefined;
  }
}
