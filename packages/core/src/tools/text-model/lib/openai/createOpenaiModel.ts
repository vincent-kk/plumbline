import type { Result } from '#core/tools/git';
import { WAIT_MS } from '../../constants/limits';
import { OPENAI, TOKENS_MAX } from '../../constants/servers';
import { NAME_SHAPES } from '../../constants/names';
import type { KeyOptions } from '../../types/keyOptions';
import type { Maker } from '../../types/maker';
import type {
  ModelChoice,
  ModelFailure,
  TextModel,
} from '../../types/textModel';
import { fieldsOf } from '../program/createLines';
import { listedName } from '../names/listedName';
import { createAsk } from '../server/createAsk';
import { readList } from '../server/readList';
import { readResponse } from './readResponse';

const MAKER: Maker = {
  server: OPENAI.server,
  headers: {},
  refusalOf: (status, { code, param }, words) => {
    if (status === 404 || code === 'model_not_found') {
      return { kind: 'unknown-model' };
    }
    return typeof param === 'string' && /^reasoning\b/.test(param)
      ? { kind: 'refused-effort', words }
      : undefined;
  },
};

/** Creates the model behind OpenAI's API, which is paid for by use. Nothing is sent before it is asked. */
export function createOpenaiModel(options: KeyOptions): TextModel {
  const ask = createAsk(MAKER, options);
  /** Lists the models before `late`. */
  const list = async (
    late: AbortSignal,
    signal: AbortSignal,
  ): Promise<Result<readonly ModelChoice[], ModelFailure>> => {
    const answer = await ask({ path: '/v1/models', late }, signal);
    const listed = answer.ok ? readList(answer.value) : answer;
    if (!listed.ok) {
      return listed;
    }
    const names = listed.value
      .map(fieldsOf)
      .sort((one, other) => Number(other.created) - Number(one.created))
      .flatMap(({ id }) => (typeof id === 'string' && id !== '' ? [id] : []));
    return { ok: true, value: names.map((name) => ({ name, label: name })) };
  };
  return {
    models: (signal) =>
      list(AbortSignal.timeout(options.waitMs ?? WAIT_MS.list), signal),
    write: async ({ effort, instructions, isWanted, model, text }, signal) => {
      if (model === undefined) {
        return { ok: false, error: { kind: 'unknown-model' } };
      }
      const late = AbortSignal.timeout(options.waitMs ?? WAIT_MS.text);
      const named = await listedName(model, NAME_SHAPES.openai, () =>
        list(late, signal),
      );
      if (!named.ok) {
        return named;
      }
      if ((await isWanted?.()) === false) {
        return { ok: false, error: { kind: 'cancelled' } };
      }
      const body = {
        ...{ model: named.value, instructions, input: text },
        ...{ max_output_tokens: TOKENS_MAX, store: false },
        ...(effort !== undefined && { reasoning: { effort } }),
      };
      const answer = await ask({ path: '/v1/responses', body, late }, signal);
      if (!answer.ok) {
        return answer;
      }
      const { model: used } = answer.value;
      options.onModel?.(typeof used === 'string' ? used : named.value);
      return readResponse(answer.value);
    },
  };
}
