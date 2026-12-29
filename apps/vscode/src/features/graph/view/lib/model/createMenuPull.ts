import type { HostMessage, KnownPull } from '#vscode/features/graph/host';
import { BAR_WORDS } from '../../constants/barWords';
import type { Speaker } from '../../types/speaker';
import type { GraphModel } from './createGraphModel';

/** What it needs of the page. */
export interface MenuPullNeeds {
  readonly model: Pick<GraphModel, 'shown'>;
  readonly say: Speaker['say'];
  /** Says shortly why nothing was done. */
  readonly hint: (text: string) => void;
}

/** The pull request of the commit whose menu is open. */
export interface MenuPull {
  /**
   * Has the host tell of a commit.
   * @param show - Called with what is known, and again whenever that is something else.
   * @returns What ends it.
   */
  follow(id: string, show: (pull: KnownPull) => void): () => void;
  /** Has GitHub asked about the commit that is followed. */
  lookUp(): void;
  /** Opens the page of the pull request that the menu named. */
  open(id: string, number: number): void;
  take(message: Extract<HostMessage, { readonly kind: 'pull-request' }>): void;
  /** Hears that the host refused a message, which can be the one that followed. */
  drop(request: number): void;
}

/** The commit of the open menu, and the request that its answers carry. */
interface Followed {
  readonly id: string;
  readonly show: (pull: KnownPull) => void;
  request: number;
  /** The host was asked again, as when it had another graph by then. */
  isRepeated: boolean;
}

/** Creates it. An answer is known by the request that it is for, so that none comes into the menu of another commit. */
export function createMenuPull({ hint, model, say }: MenuPullNeeds): MenuPull {
  let followed: Followed | undefined;
  /** Gives a commit as the host counts it now; nothing when it left the graph. */
  const placeOf = (id: string) => {
    const { shown } = model;
    const row = shown?.rowOf(id);
    return shown === undefined || row === undefined
      ? undefined
      : { graph: shown.graph, row: shown.hostRow(row) };
  };
  const followedBy = (request: number) =>
    followed?.request === request ? followed : undefined;
  return {
    follow: (id, show) => {
      const place = placeOf(id);
      if (place === undefined) {
        show({ kind: 'unknown' });
        return () => undefined;
      }
      const request = say({ kind: 'follow-pull', ...place });
      const mine = { id, show, request, isRepeated: false };
      followed = mine;
      return () => {
        if (followed === mine) {
          followed = undefined;
          say({ kind: 'leave-pull' });
        }
      };
    },
    lookUp: () => {
      if (followed !== undefined) {
        say({ kind: 'look-up-pull', follow: followed.request });
      }
    },
    open: (id, number) => {
      const place = placeOf(id);
      if (place === undefined) {
        hint(BAR_WORDS.gone);
      } else {
        say({ kind: 'open-pull', ...place, number });
      }
    },
    take: ({ pull, request }) => followedBy(request)?.show(pull),
    drop: (request) => {
      const refused = followedBy(request);
      const place = refused && placeOf(refused.id);
      if (refused !== undefined && place !== undefined && !refused.isRepeated) {
        refused.isRepeated = true;
        refused.request = say({ kind: 'follow-pull', ...place });
      } else {
        refused?.show({ kind: 'unknown' });
      }
    },
  };
}
