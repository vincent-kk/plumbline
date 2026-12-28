/** What a text of the product never holds; a commit message may. */
const LEFTOVERS = [
  /\bundefined\b/,
  /\bNaN\b/,
  /\[object /,
  /\$\([a-z-]+\)/,
  /&(?:nbsp|amp|lt|gt|quot|#\d+);/,
  /\]\(/,
  /<\/?(?:span|b|i|br|a|img)\b/,
];
const NO_PULL = 'No pull request';
/** The number that a squash adds to the title of its pull request. */
const ADDED_NUMBER = / \(#\d+\)$/;
/** Shorter lines, such as a number of lines, may well come twice. */
const TOLD_LENGTH = 8;

const linesOf = (text) => text.split('\n').map((line) => line.trim());

/**
 * Finds what is wrong with a drawn hover without looking at its picture.
 *
 * @param real - The collected line, as `types/realCase.ts` has it.
 * @param drawn.hover - The text of the hover, line by line.
 * @param drawn.lineEnd - The text at the end of the line.
 * @param drawn.untidy - What `readTidiness` found wrong.
 * @returns Each fault in words; empty for none.
 */
export function findFaults(real, { hover, lineEnd, untidy }) {
  const { trace, message } = real;
  if (hover === '') {
    return ['there is no hover'];
  }
  const lines = linesOf(hover);
  const told = lines.filter((line) => line.length >= TOLD_LENGTH);
  const numbers = (trace?.pulls ?? []).map(({ number }) => `#${number}`);
  const own = [message, ...(trace?.pulls ?? []).map((pull) => pull.title)].join(
    '\n',
  );
  const faults = [...untidy];
  const say = (isWrong, words) => isWrong && faults.push(words);
  say(lineEnd === '', 'there is no text at the end of the line');
  say(
    hover.includes(NO_PULL) && trace?.number !== undefined,
    `it says "${NO_PULL}" beside #${trace?.number}`,
  );
  say(
    trace?.number !== undefined && !hover.includes(`#${trace.number}`),
    `it does not name #${trace?.number}`,
  );
  for (const line of new Set(told)) {
    const times = told.filter((one) => one === line).length;
    // A message may repeat itself.
    say(
      times > 1 &&
        linesOf(message).filter((one) => one === line).length < times,
      `it says "${line.slice(0, 60)}" ${times} times`,
    );
  }
  for (const number of new Set(numbers)) {
    const rows = lines.filter((line) => line.startsWith(`${number} `));
    say(rows.length > 1, `it has ${rows.length} rows of ${number}`);
  }
  say(/^\n|\n\s*\n\s*\n|\n\s*$/.test(hover), 'it has an empty row');
  for (const leftover of LEFTOVERS) {
    const [found] = leftover.exec(hover) ?? [];
    say(
      found !== undefined && !leftover.test(own),
      `it shows ${JSON.stringify(found)}`,
    );
  }
  return faults;
}

/**
 * Tells what is no fault but may be better: a title that comes twice, and a text that is cut by
 * the edge of the window.
 */
export function findNotes({ trace, message }, runsOut) {
  const [title = ''] = linesOf(message);
  const wanted = title.replace(ADDED_NUMBER, '');
  const isTwice = (trace?.pulls ?? []).some(
    (pull) => pull.number === trace.number && pull.title === wanted,
  );
  return [
    ...(isTwice ? ['the pull request has the title of the commit'] : []),
    ...(runsOut ? ['the text at the line end goes past the window'] : []),
  ];
}
