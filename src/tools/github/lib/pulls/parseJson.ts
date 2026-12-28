/**
 * Parses a response body that may not be JSON, such as a proxy's error page.
 * @returns The value, or `undefined` when the text is not JSON.
 */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
