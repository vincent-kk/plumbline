import * as vscode from 'vscode';
import { sizedPicture } from '#vscode/tools/author-pictures';

/**
 * Creates what gives a picture its size for the column. It remembers them, since one author stands at many lines and a picture is
 * a long text; there are no more of them than `author-pictures` keeps.
 */
export function createPictureAddresses(): (
  picture: string,
  side: number,
) => vscode.Uri {
  const bySide = new Map<number, Map<string, vscode.Uri>>();
  return (picture, side) => {
    const known = bySide.get(side) ?? new Map<string, vscode.Uri>();
    bySide.set(side, known);
    const address =
      known.get(picture) ?? vscode.Uri.parse(sizedPicture(picture, side));
    known.set(picture, address);
    return address;
  };
}
