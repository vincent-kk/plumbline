import type { ModelFailure, TextModel } from '@plumbline/core/tools/text-model';
import {
  KEY_PLACE,
  MESSAGE_TEXT,
  PROVIDER,
  PROVIDER_MAKER,
  PROVIDER_NAME,
} from '../../constants/commitMessage';
import type { MessageSettings } from '../settings/readMessageSettings';
import { askKey, type KeyStore } from './choose/askKey';
import { askNames, type ModelNames } from './choose/askNames';
import { chooseNames } from './choose/chooseNames';
import { listModels } from './choose/listModels';
import { pick } from './choose/pick';
import { failureText } from './failureText';
import type { Writer } from './modelOf';
import { tell } from './tell';

/** What the user chose. */
export type ModelChosen =
  | { readonly provider: typeof PROVIDER.off }
  | ({ readonly provider: Writer } & ModelNames);

/** Gives what lists the models of a writer. */
export type ListedBy = (
  writer: Writer,
  key: string | undefined,
) => Pick<TextModel, 'models'>;

const { choose: text, key: keyText } = MESSAGE_TEXT;
const WRITERS = [
  ...[PROVIDER.claude, PROVIDER.codex],
  ...[PROVIDER.anthropicKey, PROVIDER.openaiKey],
] as const;

/** Where a name that the user writes would not help. */
const UNUSABLE: readonly ModelFailure['kind'][] = [
  ...(['not-found', 'signed-out', 'other-provider', 'key-refused'] as const),
];

/** Says of a writer how it is paid for, and what is sent to whom. */
const itemOf = (provider: Writer) => {
  const maker = PROVIDER_MAKER[provider];
  return {
    ...(KEY_PLACE[provider]
      ? { label: `${maker} ${text.key}`, description: text.byUse }
      : { label: PROVIDER_NAME[provider], description: text.subscription }),
    ...{ provider, detail: `${text.sends} ${maker} ${text.sent}` },
  };
};

/**
 * Asks who writes the commit messages, and by which model and effort. The names come from the program or the server at that
 * moment. A key that was entered is stored once they came.
 * @param now - Who writes them now.
 * @returns What was chosen, or nothing when the user went away or nobody could be asked.
 */
export async function chooseModel(
  now: MessageSettings['provider'],
  listedBy: ListedBy,
  keys: KeyStore,
): Promise<ModelChosen | undefined> {
  const nobody = {
    ...{ label: text.off, provider: PROVIDER.off, description: '' },
    detail: text.offDetail,
  };
  const who = await pick(
    [...WRITERS.map(itemOf), ...(now === PROVIDER.off ? [] : [nobody])],
    text.provider,
  );
  if (who === undefined) {
    return undefined;
  }
  const { provider } = who;
  if (provider === PROVIDER.off) {
    return { provider };
  }
  const place = KEY_PLACE[provider];
  const given = place && (await askKey(provider, place, keys));
  if (place && !given) {
    return undefined;
  }
  const { isNew = false, key } = given || {};
  const listed = await listModels(provider, listedBy(provider, key));
  if (!listed.ok) {
    const reason = failureText(listed.error, provider);
    if (reason === undefined) {
      return undefined;
    }
    if (isNew) {
      await tell(`${text.noList} ${reason} ${keyText.notStored}`);
      return undefined;
    }
    if (UNUSABLE.includes(listed.error.kind)) {
      await tell(reason);
      return undefined;
    }
    void tell(`${text.noList} ${reason}`);
    const names = await askNames();
    return names && { provider, ...names };
  }
  if (place && key && isNew) {
    try {
      await keys.store(place, key);
    } catch {
      await tell(keyText.storeFailed);
      return undefined;
    }
  }
  const names = await chooseNames(listed.value, place === undefined);
  return names && { provider, ...names };
}
