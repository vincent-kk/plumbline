/** Standard error kept of one call; git's own messages fit well inside this. */
export const LIMIT_BYTES = 64 * 1024;
/** git writes its progress over the same line. */
export const LINE_END = /[\r\n]/;

/** Stands where a text was cut and no whole line is left of it. */
const UNREADABLE = '[one very long line, left out]\n';

/** Collects standard error, up to a limit. */
export interface ErrorText {
  add(chunk: Buffer): void;
  /**
   * Gives whole lines only once the text was cut: a line without its beginning or its end can hold
   * a password that is no longer recognised as one.
   */
  text(): string;
}

/**
 * Creates the collector of one call.
 * @param keeps - `first` keeps what git says before anything else. `last` keeps the reason of a
 *   failure, which a hook tells after all its other output.
 */
export function createErrorText(keeps: 'first' | 'last'): ErrorText {
  let kept = Buffer.alloc(0);
  let isCut = false;
  const wholeLines = (text: string) => {
    if (keeps === 'last') {
      const end = text.search(LINE_END);
      return end === -1 ? '' : text.slice(end + 1);
    }
    return text.slice(
      0,
      text.length - (text.split(LINE_END).at(-1) ?? '').length,
    );
  };
  return {
    add: (chunk) => {
      if (keeps === 'first' && isCut) {
        return;
      }
      const all = Buffer.concat([kept, chunk]);
      isCut ||= all.length > LIMIT_BYTES;
      kept =
        keeps === 'first'
          ? all.subarray(0, LIMIT_BYTES)
          : all.subarray(-LIMIT_BYTES);
    },
    text: () => {
      const text = kept.toString('utf8');
      // A caller must not take it for a git that said nothing.
      return isCut ? wholeLines(text) || UNREADABLE : text;
    },
  };
}
