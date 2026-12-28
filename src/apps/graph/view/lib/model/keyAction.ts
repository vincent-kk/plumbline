/** What a key on the graph asks for. */
export type KeyAction =
  | { readonly kind: 'go' | 'extend' | 'reach'; readonly row: number }
  /** Moves what is picked by one place on its branch. */
  | { readonly kind: 'move'; readonly by: 1 | -1 }
  | { readonly kind: 'menu' | 'open' | 'close' | 'find' | 'toggle' };

/** What was pressed, as an event of the keyboard tells it. */
export interface Pressed {
  readonly key: string;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  /** Control, or Command on a Mac. */
  readonly isCommand: boolean;
}

/** Where the graph is. */
export interface KeyPlace {
  /** The picked row; missing when none is. */
  readonly row?: number;
  readonly count: number;
  /** How many rows a page has. */
  readonly page: number;
  readonly headRow?: number;
  /** The rows of the commits that can be moved, from the top. */
  readonly own: readonly number[];
}

const BY: Readonly<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowUp: -1 };

/** Tells what a key does. The first one that moves begins at the commit of `HEAD`. */
export function keyAction(
  { altKey, isCommand, key, shiftKey }: Pressed,
  { count, headRow = 0, own, page, row }: KeyPlace,
): KeyAction | undefined {
  const by = BY[key];
  const at = row === undefined ? -1 : own.indexOf(row);
  if (isCommand) {
    if (key.toLowerCase() === 'f') {
      return { kind: 'find' };
    }
    // Goes past commits without letting go of those that are picked; Space then picks one more.
    const next = by === undefined || at < 0 ? undefined : own[at + by];
    return next === undefined ? undefined : { kind: 'reach', row: next };
  }
  if (key === ' ') {
    return row === undefined ? undefined : { kind: 'toggle' };
  }
  // macOS has no key that sends the event for a menu.
  const isMenu = key === 'ContextMenu' || (key === 'F10' && shiftKey);
  if (isMenu || key === 'Enter') {
    const kind = isMenu ? 'menu' : 'open';
    return row === undefined ? undefined : { kind };
  }
  if (key === 'Escape') {
    return { kind: 'close' };
  }
  if (by !== undefined && altKey) {
    return at < 0 ? undefined : { kind: 'move', by };
  }
  if (by !== undefined && shiftKey && at >= 0) {
    const next = own[at + by];
    return next === undefined ? undefined : { kind: 'extend', row: next };
  }
  const steps: Readonly<Record<string, number>> = {
    ...BY,
    ...{ PageDown: page, PageUp: -page, Home: -count, End: count },
  };
  const step = steps[key];
  if (step === undefined || count === 0) {
    return undefined;
  }
  const wanted = row === undefined ? headRow : row + step;
  return { kind: 'go', row: Math.max(0, Math.min(count - 1, wanted)) };
}
