import type { Result } from '#core/tools/git';
import { CODEX_PLAIN_ITEMS } from '../../constants/codex';
import type { AskedText, ModelFailure } from '../../types/textModel';
import type { Conversation } from '../program/converse';
import { fieldsOf } from '../program/createLines';
import { codexFailure } from './codexFailure';

/** The number of the one request, which no request before it had. */
const TURN = 'turn';

/**
 * Gives a thread the text and waits for its last message. The server tells of the turn also before it answers the request
 * for it, so all that it says is read in one place.
 */
export async function runTurn(
  { next, say }: Conversation,
  threadId: string,
  { effort, text }: Pick<AskedText, 'effort' | 'text'>,
): Promise<Result<string, ModelFailure>> {
  const input = [{ type: 'text', text, text_elements: [] }];
  const params = { threadId, input, ...(effort !== undefined && { effort }) };
  say({ id: TURN, method: 'turn/start', params });
  let message: string | undefined;
  for (;;) {
    const said = await next();
    if (said.id === TURN && said.error !== undefined) {
      return { ok: false, error: codexFailure(said.error) };
    }
    const told = fieldsOf(said.params);
    if (told.threadId !== threadId) {
      continue;
    }
    if (said.method === 'item/started' || said.method === 'item/completed') {
      const { text: written, type } = fieldsOf(told.item);
      if (!CODEX_PLAIN_ITEMS.includes(type)) {
        return { ok: false, error: { kind: 'has-tools' } };
      }
      if (type === 'agentMessage' && typeof written === 'string') {
        message = written;
      }
    }
    if (said.method === 'turn/completed') {
      const { error, status } = fieldsOf(told.turn);
      return status === 'completed' && message !== undefined
        ? { ok: true, value: message }
        : { ok: false, error: codexFailure(error) };
    }
  }
}
