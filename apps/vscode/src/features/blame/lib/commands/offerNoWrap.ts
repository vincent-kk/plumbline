import * as vscode from 'vscode';
import { PRESENTATION } from '../../constants/presentation';
import type { BlameDependencies } from '../../types/blameDependencies';
import { languageName } from '../rules/languageName';
import { wrapsLines } from '../rules/wrapsLines';

/**
 * Says why a document has no column of commits, and offers to turn word wrap off for its language. Nothing is written without
 * that press, since it changes every file of the language.
 * @returns Whether its lines do not wrap any more. The settings of a workspace count more than those of the user, which is told then.
 */
export async function offerNoWrap(
  document: vscode.TextDocument,
  turnWrapOff: BlameDependencies['turnWrapOff'],
): Promise<boolean> {
  const { act, still, why } = PRESENTATION.commitColumn.linesWrap;
  // The user can change the language of the file while the message is there, which names the one of before.
  const { languageId } = document;
  const language = languageName(languageId);
  const chosen = await vscode.window.showInformationMessage(
    why.join(` ${language} `),
    { title: `${act} ${language}` },
  );
  if (chosen === undefined || !(await turnWrapOff(languageId))) {
    return false;
  }
  if (wrapsLines(document)) {
    void vscode.window.showInformationMessage(still.join(` ${language} `));
    return false;
  }
  return true;
}
