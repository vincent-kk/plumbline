import * as vscode from 'vscode';
import { escapeIcons, shownText } from '@plumbline/core/tools/safe-text';
import { DONE_SHOWN_MS, VIEW_TEXT } from '../../constants/view';
import type { HostWindow } from '../../types/hostDeps';
import type { Note } from '../../types/note';

/** Breaks up what VS Code would make a link of in a note, a command among them. */
const plain = (text: string) =>
  shownText(
    text
      .split(/[\r\n]+/)
      .map((line) => line.trim())
      .join(' '),
  ).replaceAll('](', '] (');

/** Where what a note has no room for is found, also after it was put away. */
export interface NoteLog {
  write(tone: Note['tone'], text: string): void;
  /** Brings it into sight. */
  show(): void;
}

const show = (tone: Exclude<Note['tone'], 'done'>) =>
  ({
    attention: vscode.window.showWarningMessage,
    failed: vscode.window.showErrorMessage,
  })[tone];

/**
 * Shows a note at the lower right of the window, copies what is copied there, and waits for the press. One of what went
 * well is a line of the status bar for some seconds: such notes would lie one above the other until each is put away.
 * @param log - Gets all of it at once, before the user has looked at the note.
 * @returns What is left to do for the button that was pressed.
 */
export async function showNote(
  { buttons, output, text, tone }: Note,
  log: NoteLog,
): ReturnType<HostWindow['notify']> {
  if (tone === 'done') {
    log.write(tone, output ?? text);
    vscode.window.setStatusBarMessage(escapeIcons(plain(text)), DONE_SHOWN_MS);
    return undefined;
  }
  if (output !== undefined) {
    log.write(tone, output);
  }
  const items = [
    ...buttons.map(({ act, label: title }) => ({ title, act })),
    ...(output === undefined
      ? []
      : [{ title: VIEW_TEXT.output, act: undefined }]),
  ];
  const pressed = await show(tone)(plain(text), ...items);
  if (pressed === undefined) {
    return undefined;
  }
  const { act } = pressed;
  if (act?.kind === 'copy') {
    await vscode.env.clipboard.writeText(act.text);
    return undefined;
  }
  if (act === undefined) {
    log.show();
  }
  return act;
}
