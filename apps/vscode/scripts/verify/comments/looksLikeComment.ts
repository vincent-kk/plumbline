/**
 * Tells of each line whether it looks like a comment or is empty, by its letters alone and without a parser. A block
 * begins only where a line begins with it, which is enough for lines that hold nothing else.
 */
export function looksLikeComment(text: string): boolean[] {
  let isInBlock = false;
  return text.split('\n').map((line) => {
    const words = line.trim();
    if (!isInBlock && (words === '' || words.startsWith('//'))) {
      return true;
    }
    if (!isInBlock && !words.startsWith('/*')) {
      return false;
    }
    const end = words.indexOf('*/', isInBlock ? 0 : 2);
    isInBlock = end < 0;
    return (
      isInBlock || /^(\s*\/\*.*\*\/|\s*\/\/.*)?$/.test(words.slice(end + 2))
    );
  });
}
