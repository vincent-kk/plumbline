import type { Result } from '#core/tools/git';
import { CODEX_CLIENT } from '../../constants/codex';
import type { ModelFailure } from '../../types/textModel';
import type { Conversation } from '../program/converse';
import { fieldsOf, type Fields } from '../program/createLines';
import { codexFailure } from './codexFailure';

/** Asks the server something. What it says of its own accord before the answer is passed over. */
export type AskCodex = (
  method: string,
  params: object,
) => Promise<Result<Fields, ModelFailure>>;

/** Greets the server, and gives the way to ask it. */
export async function openCodex({
  next,
  say,
}: Conversation): Promise<Result<AskCodex, ModelFailure>> {
  let last = 0;
  const ask: AskCodex = async (method, params) => {
    const id = (last += 1);
    say({ id, method, params });
    for (;;) {
      const said = await next();
      // The server asks too, by numbers of its own.
      if (said.id === id && said.method === undefined) {
        return said.error === undefined
          ? { ok: true, value: fieldsOf(said.result) }
          : { ok: false, error: codexFailure(said.error) };
      }
    }
  };
  const greeted = await ask('initialize', CODEX_CLIENT);
  if (!greeted.ok) {
    return greeted;
  }
  say({ method: 'initialized' });
  return { ok: true, value: ask };
}
