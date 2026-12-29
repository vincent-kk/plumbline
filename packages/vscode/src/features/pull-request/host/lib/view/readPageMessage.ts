import {
  flag,
  listOf,
  number,
  oneOf,
  shape,
  text,
} from '#vscode/tools/page-messages';
import { MOST_COMMENT_CHARACTERS } from '../../constants/commentLimit';
import type { ToHost } from '../../types/toHost';

/** The most of each that a message can have; far above what the page says. */
const MOST = {
  ...{ address: 2048, id: 64, name: 1000, path: 4096 },
  ...{ message: MOST_COMMENT_CHARACTERS, paths: 10_000, pull: 2 ** 31 - 1 },
};
const pull = number(1, MOST.pull);
const turn = number(0, Number.MAX_SAFE_INTEGER);
const id = text(MOST.id);
const path = text(MOST.path);

/** A reader for each message, by its kind. */
const READERS: {
  readonly [K in ToHost['kind']]: (
    value: unknown,
  ) => { readonly value: Extract<ToHost, { kind: K }> } | undefined;
} = {
  ready: shape({ kind: oneOf('ready') }),
  more: shape({ kind: oneOf('more') }),
  repository: shape({ kind: oneOf('repository') }),
  back: shape({ kind: oneOf('back') }),
  website: shape({ kind: oneOf('website') }),
  retry: shape({ kind: oneOf('retry') }),
  signIn: shape({ kind: oneOf('signIn') }),
  list: shape({
    kind: oneOf('list'),
    whose: oneOf('requested', 'mine', 'all'),
    state: oneOf('open', 'merged', 'closed'),
  }),
  preview: shape({ kind: oneOf('preview'), number: pull }),
  start: shape({ kind: oneOf('start'), number: pull }),
  branch: shape({
    kind: oneOf('branch'),
    number: pull,
    act: oneOf('switch', 'back', 'stop'),
  }),
  link: shape({ kind: oneOf('link'), address: text(MOST.address) }),
  commit: shape({ kind: oneOf('commit'), id }),
  hide: shape({ kind: oneOf('hide'), name: text(MOST.name), isOn: flag }),
  viewMode: shape({ kind: oneOf('viewMode'), isList: flag }),
  open: shape({ kind: oneOf('open'), of: id, path }),
  tick: shape({
    ...{ kind: oneOf('tick'), head: id },
    paths: listOf(path, MOST.paths),
    isViewed: flag,
  }),
  draft: shape({
    ...{ kind: oneOf('draft'), turn },
    verdict: oneOf('comment', 'approve', 'request-changes'),
    message: text(MOST.message),
  }),
  send: shape({ kind: oneOf('send'), turn }),
};

/**
 * Reads what a page said, of which nothing is trusted.
 * @returns It without anything that does not belong to it, or nothing when it is no message.
 */
export function readPageMessage(value: unknown): ToHost | undefined {
  if (typeof value !== 'object' || value === null || !('kind' in value)) {
    return undefined;
  }
  const { kind } = value;
  const readers = new Map(Object.entries(READERS));
  return typeof kind === 'string'
    ? readers.get(kind)?.(value)?.value
    : undefined;
}
