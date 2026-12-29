import type { Result } from '#core/tools/git';
import {
  CLAUDE_ARGS,
  CLAUDE_KEPT_VARIABLES,
  CLAUDE_LIMITED,
  CLAUDE_NAME,
  CLAUDE_SIGNED_OUT,
  CLAUDE_VARIABLES,
  NO_KEY,
} from '../../constants/claude';
import { WAIT_MS, WORDS_MAX } from '../../constants/limits';
import type { ProgramOptions } from '../../types/programOptions';
import type { ModelFailure, TextModel } from '../../types/textModel';
import { converse, type Conversation } from '../program/converse';
import { fieldsOf, type Fields } from '../program/createLines';
import { claudeName } from './claudeName';
import { readClaudeModels } from './readClaudeModels';

const FIRST = 'first';

/** Whether a list is there and has nothing in it. */
const isEmpty = (list: unknown) => Array.isArray(list) && list.length === 0;

const keeps = (variable: string) =>
  CLAUDE_KEPT_VARIABLES.includes(variable) || !CLAUDE_VARIABLES.test(variable);

const failure = (error: ModelFailure) => ({ ok: false, error }) as const;

const usesKey = ({ apiKeySource }: Fields) =>
  apiKeySource !== undefined && apiKeySource !== NO_KEY;

/** Begins: the answer has the models and the kind of the sign-in, and no model is asked for it. */
async function initialize({
  next,
  say,
}: Conversation): Promise<Result<Fields, ModelFailure>> {
  const request = { subtype: 'initialize' };
  say({ type: 'control_request', request_id: FIRST, request });
  for (;;) {
    const { response, type } = await next();
    const { error, response: value, subtype } = fieldsOf(response);
    if (type === 'control_response') {
      return subtype === 'success'
        ? { ok: true, value: fieldsOf(value) }
        : failure({ kind: 'failed', words: wordsOf(error) });
    }
  }
}

const wordsOf = (value: unknown) =>
  (typeof value === 'string' ? value : '').trim().slice(0, WORDS_MAX);

/** Reads the last message, with the word for what went wrong before it. */
function readResult(
  { errors, is_error: isError, result }: Fields,
  wrong: unknown,
): Result<string, ModelFailure> {
  if (isError !== true && typeof result === 'string') {
    return { ok: true, value: result };
  }
  if (CLAUDE_SIGNED_OUT.includes(wrong)) {
    return failure({ kind: 'signed-out' });
  }
  const words = wordsOf(result ?? (Array.isArray(errors) ? errors[0] : ''));
  const kind = CLAUDE_LIMITED.includes(wrong) ? 'limited' : 'failed';
  return failure({ kind, words });
}

/** Creates the model behind `claude`, which the user has installed. Nothing is started before it is asked. */
export function createClaudeModel(options: ProgramOptions): TextModel {
  return {
    models: (signal) =>
      converse(
        options,
        { name: CLAUDE_NAME, args: CLAUDE_ARGS, keeps, waitMs: WAIT_MS.list },
        signal,
        async (conversation) => {
          const begun = await initialize(conversation);
          return begun.ok
            ? { ok: true, value: readClaudeModels(begun.value.models) }
            : begun;
        },
      ),
    write: ({ effort, instructions, isWanted, model, text }, signal) =>
      converse(
        options,
        {
          ...{ name: CLAUDE_NAME, keeps, waitMs: WAIT_MS.text },
          args: [
            ...CLAUDE_ARGS,
            ...(model === undefined ? [] : ['--model', claudeName(model)]),
            ...(effort === undefined ? [] : ['--effort', effort]),
          ],
          file: { option: '--system-prompt-file', text: instructions },
        },
        signal,
        async (conversation) => {
          const begun = await initialize(conversation);
          if (!begun.ok) {
            return begun;
          }
          if (usesKey(fieldsOf(begun.value.account))) {
            return failure({ kind: 'uses-key' });
          }
          if ((await isWanted?.()) === false) {
            return failure({ kind: 'cancelled' });
          }
          const content = [{ type: 'text', text }];
          conversation.say({
            ...{ type: 'user', message: { role: 'user', content } },
            ...{ parent_tool_use_id: null, session_id: '' },
          });
          let wrong: unknown;
          for (;;) {
            const said = await conversation.next();
            if (said.type === 'system' && said.subtype === 'init') {
              const { mcp_servers: servers, model: name, tools } = said;
              if (typeof name === 'string') {
                options.onModel?.(name);
              }
              if (usesKey(said)) {
                return failure({ kind: 'uses-key' });
              }
              if ([tools, servers].some((one) => !isEmpty(one))) {
                return failure({ kind: 'has-tools' });
              }
            }
            wrong = said.type === 'assistant' ? (said.error ?? wrong) : wrong;
            if (said.type === 'result') {
              return readResult(said, wrong);
            }
          }
        },
      ),
  };
}
