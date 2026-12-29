const [OPEN, CLOSE] = [0x201c, 0x201d].map((one) => String.fromCodePoint(one));
/** All that looks like a double sign of quotation, by which a text could seem to end. */
const LOOKALIKES = [
  ...[0x201c, 0x201d, 0x201e, 0x201f, 0x2033, 0x2036, 0x275d, 0x275e, 0xff02],
];
const SIGNS = new RegExp(`[${String.fromCodePoint(...LOOKALIKES)}]`, 'g');

/** Tells a text of somebody else apart from the words of the sentence around it. */
export const inQuotes = (text: string): string =>
  `${OPEN}${text.replace(SIGNS, '"')}${CLOSE}`;
