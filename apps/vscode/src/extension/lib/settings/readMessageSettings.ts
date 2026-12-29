import { PROVIDER } from '../../constants/commitMessage';
import { SETTING_KEY, USUAL_NAMES_ONLY } from '../../constants/settings';
import type { SettingsSource } from './readSettings';

/** Who can write a message, or nobody. */
export type Provider = (typeof PROVIDER)[keyof typeof PROVIDER];

/** The settings under `plumbline.commitMessage`. */
export interface MessageSettings {
  readonly provider: Provider;
  /** Missing for what the program uses by itself. */
  readonly model?: string;
  readonly effort?: string;
  /** What the user wants of a message; empty for the usual instructions. */
  readonly instructions: string;
  readonly language: string;
  /** Rules for the files of which only the name is sent. */
  readonly namesOnly: readonly string[];
  /** Where a program is, if the user said so. */
  readonly paths: { readonly claude?: string; readonly codex?: string };
}

const textOf = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

/**
 * Reads the settings for commit messages.
 * @param source - The `plumbline` configuration section, for a folder.
 * @returns The settings. A value of another type reads as its default, and rules that are no list as the usual ones, so that
 *   a mistake sends no more than before.
 */
export function readMessageSettings(source: SettingsSource): MessageSettings {
  const read = (key: keyof typeof SETTING_KEY) =>
    textOf(source.get(SETTING_KEY[key]));
  const provider = read('messageProvider');
  const [model, effort] = [read('messageModel'), read('messageEffort')];
  const [claude, codex] = [read('messageClaudePath'), read('messageCodexPath')];
  const rules = source.get(SETTING_KEY.messageNamesOnly);
  return {
    provider:
      Object.values(PROVIDER).find((one) => one === provider) ?? PROVIDER.ask,
    ...(model !== '' && { model }),
    ...(effort !== '' && { effort }),
    instructions: read('messageInstructions'),
    language: read('messageLanguage'),
    namesOnly: Array.isArray(rules)
      ? rules.filter((rule) => typeof rule === 'string')
      : USUAL_NAMES_ONLY,
    paths: {
      ...(claude !== '' && { claude }),
      ...(codex !== '' && { codex }),
    },
  };
}
