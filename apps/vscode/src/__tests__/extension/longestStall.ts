// Finds how long VS Code's window stands still, by the pauses of a timer in its own page, and whether an icon turned before.
import { askPages } from './askPages';

const START = `(() => {
  const own = globalThis.plumblineStall = { longest: 0, last: performance.now(), hasTurned: false };
  own.timer = setInterval(() => {
    const now = performance.now();
    own.longest = Math.max(own.longest, now - own.last);
    own.last = now;
    own.hasTurned ||= [...document.querySelectorAll('.composite.title .action-label')].some((one) => one.style.backgroundImage.includes('turning-'));
  }, 20);
})()`;
const END = `(() => {
  const own = globalThis.plumblineStall;
  clearInterval(own.timer);
  return { ms: Math.max(own.longest, performance.now() - own.last), hasTurned: own.hasTurned };
})()`;

const evaluate = (port: number, expression: string) =>
  askPages(
    ...([port, 'Runtime.evaluate'] as const),
    ...([{ expression, returnByValue: true }, 'window'] as const),
  );

/** What a window did while something was done. */
export interface Stall {
  /** The longest time in milliseconds that it stood still. */
  readonly ms: number;
  /** Whether a button above a view was seen turning. */
  readonly hasTurned: boolean;
}

/** Does something, and gives what the window did meanwhile; nothing when its page does not answer. */
export async function longestStall(
  port: number,
  act: () => Promise<void>,
): Promise<Stall | undefined> {
  await evaluate(port, START);
  await act();
  const [answer] = await evaluate(port, END);
  return (answer as { result?: { value?: Stall } } | undefined)?.result?.value;
}
