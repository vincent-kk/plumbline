import { LANE_EDGE, LANE_WIDTH } from '../../constants/sizes';

/** Gives the middle of a lane, in pixels from the left of the column. */
export const laneX = (lane: number): number => LANE_EDGE + lane * LANE_WIDTH;
