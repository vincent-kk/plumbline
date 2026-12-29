import type { Result } from '#core/tools/git';
import { WAIT_MS } from '../../constants/limits';
import { ANTHROPIC, TOKENS_MAX } from '../../constants/servers';
import { NAME_SHAPES } from '../../constants/names';
import type { KeyOptions } from '../../types/keyOptions';
import type { Maker } from '../../types/maker';
import type {
  ModelChoice,
  ModelFailure,
  TextModel,
} from '../../types/textModel';
import { listedName } from '../names/listedName';
import { createAsk } from '../server/createAsk';
import { readList } from '../server/readList';
import { readAnthropicModels } from './readAnthropicModels';
import { readMessage } from './readMessage';

const MAKER: Maker = {
  server: ANTHROPIC.server,
  headers: { 'anthropic-version': ANTHROPIC.version },
  refusalOf: (status, _error, words) => {
    if (status === 404) {
      return { kind: 'unknown-model' };
    }
    // Only its words tell this one from any other bad request.
    return status === 400 && /\beffort\b/.test(words)
      ? { kind: 'refused-effort', words }
      : undefined;
  },
};

/** Creates the model behind Anthropic's API, which is paid for by use. Nothing is sent before it is asked. */
export function createAnthropicModel(options: KeyOptions): TextModel {
  const ask = createAsk(MAKER, options);
  /** Lists the models before `late`. */
  const list = async (
    late: AbortSignal,
    signal: AbortSignal,
  ): Promise<Result<readonly ModelChoice[], ModelFailure>> => {
    const models: unknown[] = [];
    let after = '';
    for (let page = 0; page < ANTHROPIC.pages; page++) {
      const path = `/v1/models?limit=${ANTHROPIC.pageSize}${after}`;
      const more = await ask({ path, late }, signal);
      if (!more.ok) {
        return more;
      }
      const listed = readList(more.value);
      if (!listed.ok) {
        return listed;
      }
      const { has_more: hasMore, last_id: last } = more.value;
      for (const one of listed.value) {
        models.push(one);
      }
      if (hasMore !== true || typeof last !== 'string') {
        break;
      }
      after = `&after_id=${encodeURIComponent(last)}`;
    }
    return { ok: true, value: readAnthropicModels(models) };
  };
  return {
    models: (signal) =>
      list(AbortSignal.timeout(options.waitMs ?? WAIT_MS.list), signal),
    write: async ({ effort, instructions, isWanted, model, text }, signal) => {
      if (model === undefined) {
        return { ok: false, error: { kind: 'unknown-model' } };
      }
      const late = AbortSignal.timeout(options.waitMs ?? WAIT_MS.text);
      const named = await listedName(model, NAME_SHAPES.anthropic, () =>
        list(late, signal),
      );
      if (!named.ok) {
        return named;
      }
      if ((await isWanted?.()) === false) {
        return { ok: false, error: { kind: 'cancelled' } };
      }
      const body = {
        ...{ model: named.value, max_tokens: TOKENS_MAX, system: instructions },
        messages: [{ role: 'user', content: text }],
        ...(effort !== undefined && { output_config: { effort } }),
      };
      const answer = await ask({ path: '/v1/messages', body, late }, signal);
      if (!answer.ok) {
        return answer;
      }
      const { model: used } = answer.value;
      options.onModel?.(typeof used === 'string' ? used : named.value);
      return readMessage(answer.value);
    },
  };
}
