/** The parts of a glob: `**` with a slash after it stands for any folders or none. */
const PARTS = /\*{2,}\/|\*{2,}|./gsu;

type Part = 'folders' | 'all' | 'name' | 'one' | { readonly letter: string };

const partOf = (text: string): Part => {
  if (text.startsWith('**')) {
    return text.endsWith('/') ? 'folders' : 'all';
  }
  return text === '*' ? 'name' : text === '?' ? 'one' : { letter: text };
};

/**
 * Tells whether a glob fits all of a text. Upper and lower case are the same for it. It takes no longer than the length of
 * both allows, whatever they repeat, which an expression made of the glob would.
 */
export function fitsGlob(glob: string, text: string): boolean {
  const parts = (glob.toLowerCase().match(PARTS) ?? []).map(partOf);
  let places = new Set<number>();
  /** Comes to a part, and past it when it can stand for nothing. */
  const reach = (to: Set<number>, at: number) => {
    to.add(at);
    const part = parts[at];
    if (part === 'folders' || part === 'all' || part === 'name') {
      reach(to, at + 1);
    }
  };
  reach(places, 0);
  for (const letter of text.toLowerCase()) {
    const next = new Set<number>();
    for (const at of places) {
      const part = parts[at];
      if (part === 'all' || (part === 'name' && letter !== '/')) {
        reach(next, at);
      } else if (part === 'folders') {
        // Only a slash ends the folders.
        next.add(at);
        if (letter === '/') {
          reach(next, at + 1);
        }
      } else if (
        part === 'one'
          ? letter !== '/'
          : typeof part === 'object' && part.letter === letter
      ) {
        reach(next, at + 1);
      }
    }
    places = next;
  }
  return places.has(parts.length);
}
