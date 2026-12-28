import { POLICY } from '../../constants/policy';
import { HOST_REFUSAL } from '../../constants/refusals';
import type { HostMessage } from '../../types/hostMessage';
import type { Search } from '../../types/pageMessage';
import type { HeldGraph } from '../graph/createHeldGraph';
import type { Told } from '../runs/createFinder';
import type { GraphTexts } from '../texts/createGraphTexts';
import { findLines } from './findLines';
import { patternOf } from './patternOf';

type Found = Extract<HostMessage, { readonly kind: 'found' }>;

/** What is searched. */
export interface Searched extends Pick<Told, 'refs'> {
  /** The graph on the screen, once it was read to its end. */
  readonly graph?: HeldGraph | undefined;
}

/** Finds rows by their title, author, id and names. */
export interface GraphSearch {
  /** Finds them, and again whenever `changed` is called, until another search or an empty one. */
  ask(request: number, search: Search): void;
  /** Call it when another graph is whole, or when the references are others. */
  changed(): void;
  /** Finds nothing while the page is hidden. */
  setVisible(isVisible: boolean): void;
  dispose(): void;
}

/** Fewer letters of an id are in too many of them, and git takes no fewer either. */
const ID = /^[0-9a-f]{4,64}$/i;
/** Each row has a line for its title and one for its author. */
const LINES = 2;

/**
 * Creates it. A search takes a few milliseconds once the texts of all rows are read.
 * @param linesOf - Gives two lines for each row of a graph, its title and its author, and reads what is missing.
 * @param searched - Gives what is on the screen now.
 */
export function createSearch(
  linesOf: GraphTexts['lines'],
  searched: () => Searched,
  post: (message: HostMessage) => void,
): GraphSearch {
  let query: { readonly request: number; readonly search: Search } | undefined;
  let texts: { readonly graph: HeldGraph; readonly text: string } | undefined;
  let reading:
    { readonly graph: HeldGraph; readonly ended: AbortController } | undefined;
  let isVisible = true;

  const forget = () => {
    reading?.ended.abort();
    reading = undefined;
    texts = undefined;
  };
  const tell = (state: Found['state'], rows: Iterable<number> = []) => {
    if (query !== undefined) {
      const { request } = query;
      const graph = searched().graph?.count ?? 0;
      post({
        kind: 'found',
        request,
        graph,
        state,
        rows: Uint32Array.from(rows),
      });
    }
  };
  /** Gives the rows of the branches and tags whose names have the pattern in them. */
  const namedRows = (graph: HeldGraph, pattern: RegExp, mostMs?: number) => {
    const { branches, remoteBranches, tags } = searched().refs;
    const named = [
      ...branches,
      ...remoteBranches.map(({ commit, name, remote }) => ({
        ...{ commit, name: `${remote}/${name}` },
      })),
      ...tags,
    ];
    const text = named.map(({ name }) => `${name}\n`).join('');
    const lines = findLines(text, pattern, mostMs);
    const commits = lines?.flatMap((line) => named[line]?.commit ?? []);
    return commits && graph.rowsOf(commits).values();
  };
  const find = (graph: HeldGraph, text: string, search: Search) => {
    const pattern = patternOf(search);
    if (pattern === undefined) {
      tell('bad-pattern');
      return;
    }
    const mostMs = search.isPattern ? POLICY.patternMaxMs : undefined;
    const lines = findLines(text, pattern, mostMs);
    const named = lines && namedRows(graph, pattern, mostMs);
    if (lines === undefined || named === undefined) {
      tell('too-slow');
      return;
    }
    const isId = !search.isPattern && ID.test(search.text);
    const rows = new Set([
      ...lines.map((line) => Math.floor(line / LINES)),
      ...named,
      ...(isId ? graph.rowsFrom(search.text) : []),
    ]);
    tell('done', Uint32Array.from(rows).sort());
  };
  const read = async (graph: HeldGraph) => {
    forget();
    const ended = new AbortController();
    reading = { graph, ended };
    const { signal } = ended;
    const found = await linesOf(graph, signal);
    if (signal.aborted) {
      return;
    }
    reading = undefined;
    if (found.ok) {
      texts = { graph, text: found.value };
      run();
    } else if (query !== undefined) {
      const { request } = query;
      query = undefined;
      post({ kind: 'refused', request, reason: HOST_REFUSAL.readFailed });
    }
  };
  /** Finds what is asked for, or has the texts read first. @returns Whether it was found. */
  const run = () => {
    const { graph } = searched();
    if (query === undefined || !isVisible || graph === undefined) {
      return false;
    }
    if (texts?.graph === graph) {
      find(graph, texts.text, query.search);
      return true;
    }
    if (reading?.graph !== graph) {
      void read(graph);
    }
    return false;
  };
  return {
    ask: (request, search) => {
      if (search.text === '') {
        query = undefined;
        forget();
        post({ kind: 'done', request });
        return;
      }
      query = { request, search };
      if (!run()) {
        tell('reading');
      }
    },
    changed: () => void run(),
    setVisible: (next) => {
      isVisible = next;
      if (next) {
        run();
      } else {
        forget();
      }
    },
    dispose: () => {
      query = undefined;
      forget();
    },
  };
}
