import * as vscode from 'vscode';

/**
 * Tells that a press did nothing here. A press that says nothing looks like a defect of the product.
 * @param what - What the product does then, after "the product".
 */
export const tellNotHere = (what: string): void =>
  void vscode.window.showInformationMessage(
    `Not connected in the preview: the product ${what}.`,
  );
