/**
 * Tells whether a name has every word that was typed, whatever their order and the size of their letters.
 * @param query - Words with spaces between them; without one every name has them.
 */
export function hasWords(name: string, query: string): boolean {
  const inside = name.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => inside.includes(word));
}
