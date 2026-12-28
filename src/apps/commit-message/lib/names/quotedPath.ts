/** The letters by which git writes some characters. */
const LETTERS: Readonly<Record<string, string>> = {
  ...{ '\u0007': 'a', '\b': 'b', '\t': 't', '\n': 'n', '\v': 'v' },
  ...{ '\f': 'f', '\r': 'r', '"': '"', '\\': '\\' },
};

const written = (character: string) => {
  const octal = character.charCodeAt(0).toString(8).padStart(3, '0');
  return `\\${LETTERS[character] ?? octal}`;
};

/** Writes a path on one line as git does with `core.quotePath=false`: in quotation marks when a character needs them. */
export const quotedPath = (path: string): string => {
  // eslint-disable-next-line no-control-regex
  const inside = path.replace(/[\u0000-\u001f\u007f"\\]/g, written);
  return inside === path ? path : `"${inside}"`;
};
