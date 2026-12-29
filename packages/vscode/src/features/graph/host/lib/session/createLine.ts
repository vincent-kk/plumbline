import type { HostMessage } from '../../types/hostMessage';

/** What a page is told through as long as its graph is open. */
export interface Line {
  /** Tells the page something, or nobody once the line has ended. */
  post(message: HostMessage): void;
  isEnded(): boolean;
  end(): void;
}

/**
 * Creates it. It is all that something may hold which can wait for hours, such as a note that nobody puts away: once it
 * has ended it leads to nothing of the graph.
 */
export function createLine(tell: (message: HostMessage) => void): Line {
  let page: typeof tell | undefined = tell;
  return {
    post: (message) => page?.(message),
    isEnded: () => page === undefined,
    end: () => (page = undefined),
  };
}
