const VERB = /^hide\s+(?=\S)/i;

/** Writes the name of a filter behind the word "Hide", which most names begin with themselves. */
export function chipName(name: string): string {
  const rest = name.replace(VERB, '');
  return rest === name ? name : rest.charAt(0).toUpperCase() + rest.slice(1);
}
