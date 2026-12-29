import type { Result } from '@plumbline/core/tools/git';
import type { GithubFailure } from '@plumbline/core/tools/github';
import { askQuery } from '@plumbline/core/src/tools/github/lib/client/askQuery';
import type { Endpoint } from '@plumbline/core/src/tools/github/lib/client/endpoint';
import type { Check, Outcome } from './createChecks';

/** A page of the files of a pull request. */
interface FilePage {
  readonly changedFiles: number;
  readonly totalCount: number;
  readonly paths: readonly string[];
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly start: string;
  readonly end: string;
}

const FIRST = 'first: 100';
const LAST = 'last: 100';

/** Creates the way to ask for one page, with the fields that the extension asks for and what tells of its place. */
const pageAsker =
  (endpoint: Endpoint, number: number, signal: AbortSignal) =>
  (
    which: string,
    cursor?: string,
  ): Promise<Result<FilePage, GithubFailure>> => {
    const { owner, repo: name } = endpoint.repository;
    const declared = cursor === undefined ? '' : ', $cursor: String!';
    const query = `query ($owner: String!, $name: String!, $number: Int!${declared}) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { changedFiles files(${which}) { totalCount pageInfo { hasNextPage hasPreviousPage startCursor endCursor } nodes { path viewerViewedState } } } } }`;
    const variables = { owner, name, number, ...(cursor && { cursor }) };
    return askQuery(
      endpoint,
      { query, variables },
      ({ data }) => {
        const { changedFiles, files } = (
          data as {
            repository: {
              pullRequest: {
                changedFiles: number;
                files: {
                  totalCount: number;
                  pageInfo: Record<string, unknown>;
                  nodes: readonly { path: string }[];
                };
              };
            };
          }
        ).repository.pullRequest;
        const { endCursor, hasNextPage, hasPreviousPage, startCursor } =
          files.pageInfo;
        return {
          value: {
            ...{ changedFiles, totalCount: files.totalCount },
            paths: files.nodes.map(({ path }) => path),
            hasNext: hasNextPage === true,
            hasPrevious: hasPreviousPage === true,
            ...{ start: String(startCursor), end: String(endCursor) },
          },
        };
      },
      signal,
    );
  };

/**
 * Creates the checks of how GitHub gives the files of one large pull request: how many there are from the start, and what
 * comes from the end. They only read. What they tell of a file is its place among those from the start, counted from 0; -1
 * is a file that did not come from there.
 */
export function fileEndChecks(
  endpoint: Endpoint,
  number: number,
  signal: AbortSignal,
): readonly Check[] {
  const ask = pageAsker(endpoint, number, signal);
  /** The files from the start, in their order. */
  const paths: string[] = [];
  let second: string | undefined;
  const placesOf = (page: FilePage) =>
    [page.paths[0], page.paths.at(-1)].map((path) =>
      path === undefined ? -1 : paths.indexOf(path),
    );
  return [
    {
      name: 'files-from-start',
      ask: async (): Promise<Outcome> => {
        let page = await ask(FIRST);
        let questions = 1;
        while (page.ok) {
          paths.push(...page.value.paths);
          const { changedFiles, end, hasNext, totalCount } = page.value;
          if (!hasNext) {
            const files = paths.length;
            return {
              seen: { questions, files, totalCount, changedFiles },
              wrong: [
                ...(files === 0 ? ['no file came'] : []),
                ...(new Set(paths).size < files ? ['a file came twice'] : []),
              ],
            };
          }
          second ??= end;
          page = await ask(`${FIRST}, after: $cursor`, end);
          questions += 1;
        }
        return { seen: { files: paths.length }, failure: page.error };
      },
    },
    {
      name: 'files-from-end',
      ask: async (): Promise<Outcome> => {
        const last = await ask(LAST);
        if (!last.ok) {
          return { failure: last.error };
        }
        const [lastFrom = -1, lastTo = -1] = placesOf(last.value);
        const seen = {
          ...{ last: last.value.paths.length, lastFrom, lastTo },
          saysMoreAfter: Number(last.value.hasNext),
          saysMoreBefore: Number(last.value.hasPrevious),
        };
        if (!last.value.hasPrevious) {
          return { seen, wrong: seen.last === 0 ? ['no file came'] : [] };
        }
        const former = await ask(`${LAST}, before: $cursor`, last.value.start);
        if (!former.ok) {
          return { seen, failure: former.error };
        }
        const [formerFrom = -1, formerTo = -1] = placesOf(former.value);
        const known = new Set(last.value.paths);
        return {
          seen: {
            ...{ ...seen, former: former.value.paths.length },
            ...{ formerFrom, formerTo },
          },
          wrong: [
            ...(seen.last === 0 ? ['no file came'] : []),
            ...(former.value.paths.some((path) => known.has(path))
              ? ['both pages have a file']
              : []),
          ],
        };
      },
    },
    {
      // Its time beside those of its two requests tells whether GitHub answers them at once.
      name: 'both-ends-at-once',
      ask: async (): Promise<Outcome> => {
        const answers = await Promise.all([
          second === undefined
            ? ask(FIRST)
            : ask(`${FIRST}, after: $cursor`, second),
          ask(LAST),
        ]);
        const failed = answers.find((one) => !one.ok);
        const files = answers.map((one) =>
          one.ok ? one.value.paths.length : 0,
        );
        const [fromStart = 0, fromEnd = 0] = files;
        return {
          seen: { fromStart, fromEnd },
          ...(failed && !failed.ok && { failure: failed.error }),
        };
      },
    },
  ];
}
