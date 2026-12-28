import { POLICY } from '../../constants/policy';
import type { AskedView, HoverView } from '../../types/hoverCard';

/** The view of the next hover. */
export interface HoverViews {
  /** Asks for the view of the next hover, which counts for its commit on its line, and not long. */
  ask(view: AskedView): void;
  /** Takes the view for a hover. Any other than the one asked for is closed. */
  take(place: Pick<AskedView, 'uri' | 'line' | 'commit'>): HoverView;
}

/**
 * Creates the memory of the one view that was asked for.
 * @param nowMs - A clock that only goes forward, in milliseconds.
 */
export function createHoverView(nowMs: () => number): HoverViews {
  let asked: { readonly view: AskedView; readonly at: number } | undefined;
  return {
    ask: (view) => {
      asked = { view, at: nowMs() };
    },
    take: ({ uri, line, commit }) => {
      const { view, at = 0 } = asked ?? {};
      asked = undefined;
      const isMeant =
        view?.uri === uri &&
        view.line === line &&
        view.commit === commit &&
        nowMs() - at <= POLICY.hoverViewMs;
      return {
        isExpanded: isMeant && view.isExpanded,
        hasAllPulls: isMeant && view.hasAllPulls,
      };
    },
  };
}
