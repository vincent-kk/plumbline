import type * as vscode from 'vscode';
import {
  MESSAGE_TEXT,
  PROVIDER_MAKER,
} from '#vscode/extension/constants/commitMessage';
import type { Writer } from '../modelOf';
import { tell } from '../tell';
import { askText } from './askText';
import { pick } from './pick';

/** The place for keys, as VS Code gives it. */
export type KeyStore = Pick<vscode.SecretStorage, 'get' | 'store' | 'delete'>;

/** A key to ask with. */
export interface GivenKey {
  readonly key: string;
  /** Whether it was just entered, and is stored nowhere. */
  readonly isNew: boolean;
}

/**
 * Asks for the API key of a server, or whether the stored one is used, replaced or deleted.
 * @param place - Its name in `keys`.
 * @returns The key; nothing when the user went away or deleted it, or when VS Code could not read it, which the user is told.
 */
export async function askKey(
  writer: Writer,
  place: string,
  keys: KeyStore,
): Promise<GivenKey | undefined> {
  const { key: text } = MESSAGE_TEXT;
  const maker = PROVIDER_MAKER[writer];
  let stored;
  try {
    stored = await keys.get(place);
  } catch {
    await tell(text.readFailed);
    return undefined;
  }
  if (stored !== undefined) {
    const what = await pick(
      [text.useStored, text.enterOther, text.remove].map((label) => ({
        label,
      })),
      text.which,
    );
    if (what?.label === text.useStored) {
      return { key: stored, isNew: false };
    }
    if (what?.label === text.remove) {
      const [before, after] = text.removed;
      const end = await Promise.resolve(keys.delete(place)).then(
        () => `${before} ${maker} ${after}`,
        () => text.removeFailed,
      );
      await tell(end);
    }
    if (what?.label !== text.enterOther) {
      return undefined;
    }
  }
  const key = await askText(`${maker} ${text.enter}`, true);
  return key ? { key, isNew: true } : undefined;
}
