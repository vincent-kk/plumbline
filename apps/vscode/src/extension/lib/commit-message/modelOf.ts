import { usualPlaces, type SystemKind } from '@plumbline/core/tools/platform';
import {
  createAnthropicModel,
  createClaudeModel,
  createCodexModel,
  createOpenaiModel,
  type TextModel,
} from '@plumbline/core/tools/text-model';
import { PROVIDER } from '../../constants/commitMessage';
import type {
  MessageSettings,
  Provider,
} from '../settings/readMessageSettings';

/** Those who write. */
export type Writer = Exclude<Provider, 'ask' | 'off'>;

/** Tells whether somebody writes: not while nobody is chosen yet, nor when the user wants nobody. */
export const isWriter = (provider: Provider): provider is Writer =>
  provider !== PROVIDER.ask && provider !== PROVIDER.off;

const CREATE = { claude: createClaudeModel, codex: createCodexModel } as const;

const CREATE_WITH_KEY = {
  [PROVIDER.anthropicKey]: createAnthropicModel,
  [PROVIDER.openaiKey]: createOpenaiModel,
} as const;

/** An address of this machine where nobody listens. */
const NOBODY = 'http://127.0.0.1:1';

/** Of the settings what a model is made of, and the key that is in none of them. */
export type ModelSettings = Pick<MessageSettings, 'paths'> & {
  /** Missing for a program. */
  readonly key?: string;
};

/** What a model is made with. */
export interface ModelSurroundings {
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly home: string;
  readonly kind: SystemKind;
  /** A test finds a program only by the path in the settings, and reaches no server, so that it never asks a model. */
  readonly isTest: boolean;
  /** Is told whom the program asks, by the name in its settings. */
  readonly onProvider?: (writer: Writer, name: string) => void;
  /** Is told which model writes, by the name that the one who was asked gives it. */
  readonly onModel?: (writer: Writer, name: string) => void;
}

/** Creates the model of a writer. No program is started for it, and nothing is sent. */
export function modelOf(
  writer: Writer,
  { key = '', paths }: ModelSettings,
  { environment, home, isTest, kind, onModel, onProvider }: ModelSurroundings,
): TextModel {
  const told = { onModel: (name: string) => onModel?.(writer, name) };
  if (writer === PROVIDER.anthropicKey || writer === PROVIDER.openaiKey) {
    const server = isTest ? { server: NOBODY } : {};
    return CREATE_WITH_KEY[writer]({ key, ...told, ...server });
  }
  const named = paths[writer];
  const isHidden = isTest && named === undefined;
  return CREATE[writer]({
    environment: isHidden ? { PATH: '' } : environment,
    fixedPaths: isTest
      ? []
      : usualPlaces(writer, { home, env: environment, kind }),
    ...(named !== undefined && { path: named }),
    ...told,
    onProvider: (name) => onProvider?.(writer, name),
  });
}
