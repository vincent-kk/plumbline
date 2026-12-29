import * as vscode from 'vscode';
import type { TextModel } from '@plumbline/core/tools/text-model';
import {
  MESSAGE_TEXT,
  PROVIDER_NAME,
} from '#vscode/extension/constants/commitMessage';
import type { Writer } from '../modelOf';

/** Lists the models of a writer under a notification by which the user can end it. */
export function listModels(
  writer: Writer,
  model: Pick<TextModel, 'models'>,
): Thenable<Awaited<ReturnType<TextModel['models']>>> {
  const stopping = new AbortController();
  return vscode.window.withProgress(
    {
      ...{ location: vscode.ProgressLocation.Notification, cancellable: true },
      title: `${MESSAGE_TEXT.choose.asking} ${PROVIDER_NAME[writer]}`,
    },
    (_progress, token) => {
      token.onCancellationRequested(() => stopping.abort());
      return model.models(stopping.signal);
    },
  );
}
