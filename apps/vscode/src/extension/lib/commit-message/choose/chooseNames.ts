import {
  modelFamilies,
  type TextModel,
} from '@plumbline/core/tools/text-model';
import { MESSAGE_TEXT } from '#vscode/extension/constants/commitMessage';
import { askNames, type ModelNames } from './askNames';
import { chooseEffort } from './chooseEffort';
import { pick } from './pick';

/** The models that were listed. */
type Models = Extract<
  Awaited<ReturnType<TextModel['models']>>,
  { ok: true }
>['value'];

/**
 * Asks for a model and how much it thinks. The families come first, each of which stays the newest one of its own; the
 * single models are behind them, or stand in the first list when there is no family.
 * @param hasUsual - Whether there is a model when none is named, as a program has one.
 * @returns The names; nothing when the user went away.
 */
export async function chooseNames(
  models: Models,
  hasUsual: boolean,
): Promise<ModelNames | undefined> {
  const { choose: text } = MESSAGE_TEXT;
  const usual = {
    ...{ label: text.usual, description: text.usualModel, name: '' },
    ...{ efforts: [], act: undefined },
  };
  const first = hasUsual ? [usual] : [];
  const single = [
    ...models.map(({ efforts, label, name }) => ({
      ...{ label, description: name, name, efforts, act: undefined },
    })),
    { label: text.other, name: '', efforts: [], act: 'write' as const },
  ];
  const families = modelFamilies(models).map(
    ({ efforts, label, name, newest }) => ({
      ...{ label, name, efforts, act: undefined },
      description: newest
        ? `${text.newest}, ${text.now} ${newest}`
        : text.newest,
    }),
  );
  const version = {
    ...{ label: text.version, name: '', efforts: [], act: 'version' as const },
  };
  let chosen = await pick(
    [...first, ...(families.length > 0 ? [...families, version] : single)],
    text.model,
  );
  if (chosen?.act === 'version') {
    chosen = await pick(single, text.model);
  }
  if (chosen === undefined) {
    return undefined;
  }
  if (chosen.act === 'write') {
    return askNames();
  }
  const effort = await chooseEffort(chosen.efforts);
  return effort === undefined ? undefined : { model: chosen.name, effort };
}
