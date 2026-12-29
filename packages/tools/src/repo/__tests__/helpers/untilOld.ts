import { CLOCK_MS } from '../../constants/clockMs';

/**
 * Waits until what was written before is no news to whoever listens from now on. A fast git ends a commit less than
 * `CLOCK_MS` before the next line of a test, and then the watch rightly tells of it.
 */
export const untilOld = () =>
  new Promise((done) => setTimeout(done, 2 * CLOCK_MS));
