import type { HostMessage, SeekEnd } from '#vscode/features/graph/host';
import type { LoadedGraph } from './createLoadedGraph';

type Seek = Extract<HostMessage, { readonly kind: 'seek' }>;

/** What a search for a commit has the page do. */
export interface SoughtNeeds {
  readonly shown: () => Pick<LoadedGraph, 'rowOf'> | undefined;
  /** Goes to the row of the commit. */
  readonly onFound: (row: number) => void;
  /** Shows that a commit is waited for, or nothing any more. */
  readonly onWait: (commit?: string) => void;
  /** Says why the graph does not go to the commit. */
  readonly onEnd: (seek: Seek & { readonly why: SeekEnd }) => void;
}

/** The commit that another view named, until its row is here. */
export interface Sought {
  take(message: Seek): void;
  /** Goes to the commit when its row is here by now. Call it after every change of the graph. */
  look(): void;
  /** Gives it up, as when the user goes elsewhere meanwhile; what the host says of it later is not heard. */
  leave(): void;
}

const hasEnded = (message: Seek): message is Seek & { why: SeekEnd } =>
  message.why !== undefined;

/** Creates it, with nothing to look for. */
export function createSought({
  onEnd,
  onFound,
  onWait,
  shown,
}: SoughtNeeds): Sought {
  let sought: Seek | undefined;
  const leave = () => {
    if (sought !== undefined) {
      sought = undefined;
      onWait();
    }
  };
  const look = () => {
    const row = sought && shown()?.rowOf(sought.commit);
    if (row !== undefined) {
      leave();
      onFound(row);
    }
  };
  return {
    ...{ leave, look },
    take: (message) => {
      if (!hasEnded(message)) {
        sought = message;
        onWait(message.commit);
        look();
      } else if (message.seek === sought?.seek) {
        leave();
        onEnd(message);
      }
    },
  };
}
