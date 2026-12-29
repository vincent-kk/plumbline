import type { Result } from '#core/tools/git';
import {
  CODEX_ARGS,
  CODEX_ISOLATED,
  CODEX_KEY_ACCOUNT,
  CODEX_KEY_VARIABLES,
  CODEX_MAKER,
  CODEX_NAME,
  CODEX_PAGES,
} from '../../constants/codex';
import { WAIT_MS } from '../../constants/limits';
import type { ProgramOptions } from '../../types/programOptions';
import { NAME_SHAPES } from '../../constants/names';
import type {
  ModelChoice,
  ModelFailure,
  TextModel,
} from '../../types/textModel';
import { listedName } from '../names/listedName';
import { converse, type Conversation } from '../program/converse';
import { fieldsOf } from '../program/createLines';
import { openCodex, type AskCodex } from './openCodex';
import { readCodexModels } from './readCodexModels';
import { runTurn } from './runTurn';

const CALL = {
  ...{ name: CODEX_NAME, args: CODEX_ARGS },
  keeps: (variable: string) => !CODEX_KEY_VARIABLES.test(variable),
};

const failure = (error: ModelFailure) => ({ ok: false, error }) as const;

/** Tells why the account may not be used. Of its answer only the kind is read. */
async function refusedAccount(
  ask: AskCodex,
): Promise<ModelFailure | undefined> {
  const read = await ask('account/read', {});
  if (!read.ok) {
    return read.error;
  }
  const { account, requiresOpenaiAuth } = read.value;
  if (fieldsOf(account).type === CODEX_KEY_ACCOUNT) {
    return { kind: 'uses-key' };
  }
  if (requiresOpenaiAuth === false) {
    return { kind: 'other-provider' };
  }
  return account ? undefined : { kind: 'signed-out' };
}

/** Creates the model behind `codex`, which the user has installed. Nothing is started before it is asked. */
export function createCodexModel(options: ProgramOptions): TextModel {
  /** Speaks with it once it is known that the account may be used. */
  const speak = <T>(
    waitMs: number,
    signal: AbortSignal,
    act: (
      ask: AskCodex,
      conversation: Conversation,
    ) => Promise<Result<T, ModelFailure>>,
  ) =>
    converse(options, { ...CALL, waitMs }, signal, async (conversation) => {
      const opened = await openCodex(conversation);
      if (!opened.ok) {
        return opened;
      }
      const refused = await refusedAccount(opened.value);
      return refused === undefined
        ? act(opened.value, conversation)
        : failure(refused);
    });
  const list = async (
    ask: AskCodex,
  ): Promise<Result<readonly ModelChoice[], ModelFailure>> => {
    const models: unknown[] = [];
    let cursor: unknown;
    for (let page = 0; page < CODEX_PAGES; page++) {
      const more = await ask('model/list', cursor ? { cursor } : {});
      if (!more.ok) {
        return more;
      }
      const { data, nextCursor } = more.value;
      for (const one of Array.isArray(data) ? data : []) {
        models.push(one);
      }
      if (!nextCursor) {
        break;
      }
      cursor = nextCursor;
    }
    return { ok: true, value: readCodexModels(models) };
  };
  return {
    models: (signal) => speak(WAIT_MS.list, signal, list),
    write: ({ effort, instructions, isWanted, model, text }, signal) =>
      speak(WAIT_MS.text, signal, async (ask, conversation) => {
        const named =
          model === undefined
            ? undefined
            : await listedName(model, NAME_SHAPES.openai, () => list(ask));
        if (named?.ok === false) {
          return named;
        }
        const opened = await ask('thread/start', {
          ...CODEX_ISOLATED,
          ...(named && { model: named.value }),
          baseInstructions: instructions,
        });
        if (!opened.ok) {
          return opened;
        }
        const { isolatedDynamicTools, modelProvider, thread } = opened.value;
        if (typeof modelProvider === 'string') {
          options.onProvider?.(modelProvider);
        }
        const used = opened.value.model ?? named?.value;
        if (typeof used === 'string') {
          options.onModel?.(used);
        }
        if (isolatedDynamicTools !== true) {
          return failure({ kind: 'has-tools' });
        }
        if (modelProvider !== CODEX_MAKER) {
          return failure({ kind: 'other-provider' });
        }
        if ((await isWanted?.()) === false) {
          return failure({ kind: 'cancelled' });
        }
        const { id } = fieldsOf(thread);
        return typeof id === 'string'
          ? runTurn(conversation, id, {
              text,
              ...(effort !== undefined && { effort }),
            })
          : failure({ kind: 'failed', words: '' });
      }),
  };
}
