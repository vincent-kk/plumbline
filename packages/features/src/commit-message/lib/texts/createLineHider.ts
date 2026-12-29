import { redactSecrets } from '@plumbline/tools/git';

/** The places of a change. git writes a part of an earlier line behind them, in which no secret would be known. */
const HUNK = /^@@ .*? @@/;
const KEY = {
  begin: /-----BEGIN (?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?-----/,
  end: /-----END (?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?-----/,
} as const;
/** A line of letters that are data alone. In a change within a key, the line that names it can be too far away to be there. */
const DATA = /^\s*[A-Za-z0-9+/]{60,}={0,2}\s*$/;
/** What may be the last line of such data. */
const LAST = /^\s*[A-Za-z0-9+/]+={0,2}\s*$/;
const MASK = '***';

/**
 * Creates what hides the secrets in the lines of one patch, which come one by one. A private key has many of them, so it is
 * kept in mind whether one has begun; it ends with the change at the latest.
 * @returns Takes a line with the character that says what became of it, and gives it as it can be sent.
 */
export function createLineHider(): (line: string) => string {
  let isInKey = false;
  let isInData = false;
  return (line) => {
    const [places] = HUNK.exec(line) ?? [];
    if (places !== undefined) {
      isInKey = false;
      isInData = false;
      return places;
    }
    const [mark, content] = [line.slice(0, 1), line.slice(1)];
    const isEnd = KEY.end.test(content);
    const isKey = isInKey && !isEnd;
    isInKey = isKey || (!isEnd && KEY.begin.test(content));
    isInData = DATA.test(content) || (isInData && LAST.test(content));
    return mark + (isKey || isInData ? MASK : redactSecrets(content));
  };
}
