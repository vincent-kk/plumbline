import type { Result } from '#core/tools/git';
import type { GithubFailure } from '../../types/pulls';
import type { RequestStop } from '../../types/requestStop';
import type { Endpoint } from './endpoint';
import type { Write } from './sendWithToken';
import { asLimit } from '../http/asLimit';
import { classifyResponse } from '../http/classifyResponse';
import { graphqlFailure } from '../pulls/graphqlFailure';
import { parseJson } from '../pulls/parseJson';

/** A GraphQL request; what comes from outside travels in `variables` only. */
export interface Query {
  readonly query: string;
  readonly variables: Readonly<Record<string, string | number | object>>;
}

/** A parsed body: its data and its errors, neither trusted to have any form. */
export interface QueryAnswer {
  readonly data?: unknown;
  readonly errors?: unknown;
  /** When the server answered, by its own clock, in Unix seconds; missing when it did not say. */
  readonly answeredAt?: number;
}

/**
 * Sends one GraphQL request.
 * @param read - Reads the data beside its expected errors; `undefined` when it is not what was asked for. It also gets the
 *   way to write with the token that was answered.
 * @param isExpected - Whether the errors of an answer are part of what it says.
 * @returns What `read` gave, or the failure of the request or of the answer.
 */
export async function askQuery<T>(
  { addresses, ask }: Pick<Endpoint, 'addresses' | 'ask'>,
  query: Query,
  read: (
    answer: QueryAnswer,
    write: Write,
  ) => { readonly value: T } | undefined,
  stop: RequestStop | undefined,
  isExpected: (answer: QueryAnswer) => boolean = () => false,
): Promise<Result<T, GithubFailure>> {
  const body = JSON.stringify(query);
  const url = new URL(addresses.graphql);
  return ask({ method: 'POST', url, body }, stop, (response, write) => {
    const refused = classifyResponse(response);
    if (refused !== undefined) {
      return { ok: false, error: refused };
    }
    const parsed = (parseJson(response.body) ?? {}) as QueryAnswer;
    const failure = isExpected(parsed)
      ? undefined
      : graphqlFailure(parsed.errors);
    if (failure !== undefined) {
      return { ok: false, error: asLimit(failure, response) };
    }
    const { data, errors } = parsed;
    const answeredAt = Date.parse(String(response.headers.date)) / 1000;
    const found = read(
      { data, errors, ...(Number.isFinite(answeredAt) && { answeredAt }) },
      write,
    );
    return found === undefined
      ? { ok: false, error: { kind: 'failed', reason: 'malformed' } }
      : { ok: true, value: found.value };
  });
}
