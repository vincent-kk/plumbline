/** The side of the square of a glyph, in units of the font. */
export const SIDE = 2048;
/** What bounds a glyph without points. */
const NOTHING = [0, 0, 0, 0];

const bytes = (size, values) => {
  const made = Buffer.alloc(values.length * size);
  values.forEach((value, at) =>
    size === 1
      ? made.writeUInt8(value & 0xff, at)
      : size === 2
        ? made.writeUInt16BE(value & 0xffff, at * size)
        : made.writeUInt32BE(value >>> 0, at * size),
  );
  return made;
};
const u8 = (...values) => bytes(1, values);
const u16 = (...values) => bytes(2, values);
const u32 = (...values) => bytes(4, values);
const padded = (table) =>
  Buffer.concat([table, Buffer.alloc(-table.length & 3)]);
const sumOf = (table) => {
  const all = padded(table);
  let sum = 0;
  for (let at = 0; at < all.length; at += 4) {
    sum = (sum + all.readUInt32BE(at)) >>> 0;
  }
  return sum;
};
const boundsOf = (points) => {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return points.length === 0
    ? NOTHING
    : [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/** Writes the outlines of a glyph, which can overlap. */
function glyphTable(outlines) {
  const points = outlines.flat();
  if (points.length === 0) {
    return Buffer.alloc(0);
  }
  let last = -1;
  const ends = outlines.map((outline) => (last += outline.length));
  const steps = (key) =>
    points.map((point, at) => point[key] - (points[at - 1]?.[key] ?? 0));
  return padded(
    Buffer.concat([
      u16(outlines.length, ...boundsOf(points), ...ends, 0),
      // The first flag says that outlines overlap, for systems that draw them in another way then.
      u8(
        ...points.map(({ isOn }, at) => (isOn ? 1 : 0) | (at === 0 ? 0x40 : 0)),
      ),
      ...[u16(...steps('x')), u16(...steps('y'))],
    ]),
  );
}

/** Tells which glyph a character has; the characters are in their order. */
function characterTable(glyphs) {
  const ranges = [
    ...glyphs.map(({ character }, at) => [character, at + 1 - character]),
    [0xffff, 1],
  ];
  const count = ranges.length;
  const step = Math.floor(Math.log2(count));
  const search = 2 * 2 ** step;
  const body = u16(
    ...[2 * count, search, step, 2 * count - search],
    ...[...ranges.map(([one]) => one), 0],
    ...ranges.map(([one]) => one),
    ...ranges.map(([, delta]) => delta),
    ...ranges.map(() => 0),
  );
  return Buffer.concat([
    ...[u16(0, 1, 3, 1), u32(12)],
    ...[u16(4, body.length + 6, 0), body],
  ]);
}

function nameTable(family) {
  const texts = {
    ...{ 1: family, 2: 'Regular', 3: family, 4: family },
    ...{ 5: 'Version 1.0', 6: family },
  };
  const written = Object.entries(texts).map(([id, text]) => ({
    id: Number(id),
    text: Buffer.from(text, 'utf16le').swap16(),
  }));
  let at = 0;
  const rows = written.flatMap(({ id, text }) => {
    const row = [3, 1, 0x409, id, text.length, at];
    at += text.length;
    return row;
  });
  return Buffer.concat([
    u16(0, written.length, 6 + rows.length * 2, ...rows),
    ...written.map(({ text }) => text),
  ]);
}

/**
 * Writes a TrueType font of icons. Each fills a square from the line of the letters up, as those of VS Code's own font do. The
 * same icons give the same bytes.
 * @param family - The name of the font, of letters, digits and dashes.
 * @param glyphs - Icons in the order of their characters: outlines of points `{ x, y, isOn }` in whole units of `SIDE`, those
 *   that are filled around to the right.
 */
export function writeTrueType(family, glyphs) {
  // The first glyph of a font is for characters that it has not.
  const shapes = [[], ...glyphs.map(({ outlines }) => outlines)];
  const drawn = shapes.map(glyphTable);
  const places = drawn.reduce(
    (all, { length }) => [...all, all.at(-1) + length],
    [0],
  );
  const points = shapes.map((outlines) => outlines.flat());
  const [left, bottom, right, top] = boundsOf(points.flat());
  const most = (counts) => Math.max(...counts);
  const characters = glyphs.map(({ character }) => character);
  const tables = {
    'OS/2': Buffer.concat([
      u16(4, SIDE, 400, 5, 0),
      ...[u16(...Array(10).fill(0)), u16(0), u8(...Array(10).fill(0))],
      ...[u32(0, 0, 0, 0), Buffer.from('PLMB'), u16(0x40)],
      u16(Math.min(...characters), Math.max(...characters)),
      ...[u16(SIDE, 0, 0, SIDE, 0), u32(0, 0)],
      u16(0, 0, 0, 32, 0),
    ]),
    cmap: characterTable(glyphs),
    glyf: Buffer.concat(drawn),
    head: Buffer.concat([
      ...[u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(3, SIDE)],
      // No time of its making, which would change with each one.
      u32(0, 0, 0, 0),
      u16(left, bottom, right, top, 0, 8, 2, 1, 0),
    ]),
    hhea: Buffer.concat([
      ...[u32(0x10000), u16(SIDE, 0, 0, SIDE, left, SIDE - right, right)],
      u16(1, 0, 0, 0, 0, 0, 0, 0, shapes.length),
    ]),
    hmtx: u16(...points.flatMap((one) => [SIDE, boundsOf(one)[0]])),
    loca: u32(...places),
    maxp: Buffer.concat([
      ...[u32(0x10000), u16(shapes.length, most(points.map((p) => p.length)))],
      u16(most(shapes.map((outlines) => outlines.length))),
      u16(0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0),
    ]),
    name: nameTable(family),
    post: u32(0x30000, 0, 0, 0, 0, 0, 0, 0),
  };
  const names = Object.keys(tables);
  const step = Math.floor(Math.log2(names.length));
  let at = 12 + 16 * names.length;
  const rows = names.map((name) => {
    const table = tables[name];
    const row = [Buffer.from(name), u32(sumOf(table), at, table.length)];
    at += padded(table).length;
    return Buffer.concat(row);
  });
  const font = Buffer.concat([
    ...[u32(0x10000), u16(names.length, 16 * 2 ** step, step)],
    ...[u16(16 * (names.length - 2 ** step)), ...rows],
    ...names.map((name) => padded(tables[name])),
  ]);
  const head = font.readUInt32BE(12 + 16 * names.indexOf('head') + 8);
  font.writeUInt32BE((0xb1b0afba - sumOf(font)) >>> 0, head + 8);
  return font;
}
