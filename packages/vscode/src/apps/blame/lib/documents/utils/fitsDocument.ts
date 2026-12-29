import type * as vscode from 'vscode';
import { countedLines } from './countedLines';

/**
 * Tells whether a table can be of a document's text by its number of lines. git ends a line only at a line feed, and VS
 * Code at a lone carriage return too, so that a table of the same text can have fewer lines.
 * @param lineCount - The number of lines that git counted.
 */
export function fitsDocument(
  lineCount: number,
  document: vscode.TextDocument,
): boolean {
  const count = countedLines(document);
  const isEmpty = count < document.lineCount;
  // The second byte of the last line feed is a line of its own for git, unless an attribute has git convert the file.
  const hasHalfLine = isEmpty && document.encoding === 'utf16le';
  return lineCount === count || (hasHalfLine && lineCount === count + 1);
}
