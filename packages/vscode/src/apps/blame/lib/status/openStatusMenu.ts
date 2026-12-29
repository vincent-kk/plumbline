import * as vscode from 'vscode';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import type { StatusScreen } from '../../types/blameDependencies';
import { shownEditor } from '../documents/utils/shownEditor';
import { shownFileEditor } from '../documents/utils/shownFileEditor';
import { statusLine } from '@plumbline/core/tools/safe-text';
import type { StatusText } from '../rules/statusFor';
import { currentStatus } from './currentStatus';
import { isBlamed } from './isBlamed';
import { whyNoBlame } from './whyNoBlame';

/** The VS Code command that gives the focus to the editor in front, or to its empty place. */
const FOCUS_EDITOR_COMMAND = 'workbench.action.focusActiveEditorGroup';

/** What the list of the status bar does. */
export interface StatusMenuNeeds {
  /** What it offers first. */
  readonly screens: readonly StatusScreen[];
  /** Whether whole-file blame is on. */
  readonly isOn: boolean;
  /** Turns it on or off. */
  readonly onHeatmap: () => void;
  /** Does what helps the document. */
  readonly onFix: (
    act: NonNullable<StatusText['fix']>['act'],
    uri: string,
  ) => void;
}

interface Entry extends vscode.QuickPickItem {
  readonly run?: () => void;
}

/** Writes both lines of an entry, the second as far to the right as the first, where the icon is. */
const linesOf = (icon: string, label: string, detail: string) => ({
  label: statusLine({ icon, text: label }),
  detail: statusLine({ icon: PRESENTATION.statusItem.emptyIcon, text: detail }),
});

/**
 * Opens the list of the status bar (card `len-26`) for the file that is shown, and does what is chosen. A file
 * that is shown later changes nothing about it. The focus goes to the editor when it closes: VS Code gives it back to
 * the item, where keys do nothing, and opens the tooltip of an item with the focus wherever the pointer is.
 */
export async function openStatusMenu(
  records: ReadonlyMap<string, DocumentRecord>,
  { isOn, onFix, onHeatmap, screens: offered }: StatusMenuNeeds,
): Promise<void> {
  const {
    heatmap: { detail, icon, label },
    isOn: on,
    name,
    placeholder,
  } = PRESENTATION.statusItem;
  const uri = shownEditor(records)?.document.uri.toString() ?? '';
  const record = records.get(uri);
  const file = records.get(
    shownFileEditor(records)?.document.uri.toString() ?? '',
  );
  const status = currentStatus(record)?.text;
  const { fix } = status ?? {};
  // Once it is on, every file can turn it off. A version has none, and the file beside it can.
  const obstacle = isOn || isBlamed(file) ? undefined : whyNoBlame(file);
  const screens = offered.map(({ command, detail, icon, label }): Entry => ({
    ...linesOf(icon, label, detail),
    run: () => void vscode.commands.executeCommand(command),
  }));
  const heatmap: Entry = {
    ...linesOf(icon, label, obstacle ?? detail),
    ...(isOn && { description: on }),
    ...(obstacle === undefined && { run: onHeatmap }),
  };
  const problems: Entry[] =
    status === undefined || fix === undefined
      ? []
      : [
          {
            ...linesOf(status.icon, status.text, status.tooltip),
            description: fix.text,
            run: () => onFix(fix.act, uri),
          },
          { label: '', kind: vscode.QuickPickItemKind.Separator },
        ];
  const isNote = status !== undefined && fix === undefined;
  const chosen = await vscode.window.showQuickPick(
    [...problems, ...screens, heatmap],
    {
      title: name,
      // What needs nobody is told here, so that the entries stay the same.
      placeHolder: isNote ? `${status.text}. ${status.tooltip}` : placeholder,
    },
  );
  await vscode.commands.executeCommand(FOCUS_EDITOR_COMMAND);
  // What helps a file is of no use once that is closed.
  if (
    chosen !== undefined &&
    (!problems.includes(chosen) || records.has(uri))
  ) {
    chosen.run?.();
  }
}
