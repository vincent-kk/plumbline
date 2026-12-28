import { createLaneLayout } from '../../lib/lanes/createLaneLayout';
import type { PlacedGraph } from './checkLanes';
import { laneRows, type Commits } from './laneRows';

/** Places commits all at once. */
export function place(commits: Commits): PlacedGraph {
  const layout = createLaneLayout();
  const placed = layout.add(laneRows(commits));
  return { ...placed, segments: layout.segments };
}
