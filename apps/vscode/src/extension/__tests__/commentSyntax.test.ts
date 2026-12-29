// filid:contract AC-extension-comment-syntax
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readCommentSyntax } from '../lib/settings/readCommentSyntax';

// The entry point of the reviewer also leads to what stands in the editors.
vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const read = (value: unknown) =>
  readCommentSyntax({
    get: (key) => (key === 'pullRequest.commentSyntax' ? value : undefined),
  });

/** The default of `plumbline.pullRequest.commentSyntax` in the manifest. */
const defaultInManifest = (): Record<string, unknown> => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8'),
  );
  const properties = Object.assign(
    {},
    ...manifest.contributes.configuration.map(
      (group: { properties: object }) => group.properties,
    ),
  );
  return properties['plumbline.pullRequest.commentSyntax'].default;
};

describe('how the comments of the languages are written', () => {
  it('is known by default for some of them, each of which can be used', () => {
    const table = defaultInManifest();
    const { languages, problems } = read(table);
    expect(problems).toEqual([]);
    expect(languages).toEqual(Object.values(table));
    const endings = languages.flatMap((one) => one.endings);
    expect(new Set(endings).size).toBe(endings.length);
    expect(endings).toEqual(
      expect.arrayContaining([
        ...['.go', '.java', '.kt', '.rs', '.c', '.cpp', '.h', '.cs'],
        ...['.swift', '.dart', '.py'],
      ]),
    );
  });

  it('has the default that the tests of the comments use', () => {
    const fixture = path.join(
      __dirname,
      '../../../../../packages/core/src/features/pull-request/diff/__tests__/fixtures/commentSyntax.json',
    );
    expect(defaultInManifest()).toEqual(
      JSON.parse(fs.readFileSync(fixture, 'utf8')),
    );
  });

  it('can go to another thread, though VS Code gives it as a proxy', () => {
    const proxied = (value: object): object =>
      new Proxy(value, {
        get: (target, key) => {
          const found: unknown = Reflect.get(target, key);
          return typeof found === 'object' && found !== null
            ? proxied(found)
            : found;
        },
      });
    const lua = { endings: ['.lua'], block: [{ start: '--[[', end: ']]' }] };
    const { languages } = read(proxied({ lua }));
    expect(structuredClone(languages)).toEqual([lua]);
  });

  it('leaves out a language that is wrong, and says which keys are', () => {
    const lua = { endings: ['.lua'], line: ['--'] };
    const { languages, problems } = read({
      lua,
      gone: null,
      text: 'a',
      none: {},
      dotless: { endings: ['lua'] },
      misspelt: { ...lua, string: [] },
      pattern: { ...lua, strings: [{ start: '(' }], keep: ['['] },
      half: { ...lua, block: [{ start: '--[[' }] },
      odd: { ...lua, strings: [{ start: '"', end: '"', code: ['${'] }] },
    });
    expect(languages).toEqual([lua]);
    const said = 'plumbline.pullRequest.commentSyntax: ';
    expect(problems.map((one) => one.replace(said, ''))).toEqual([
      '"text" is left out. It is no object',
      '"none" is left out. Not usable: "endings"',
      '"dotless" is left out. Not usable: "endings"',
      '"misspelt" is left out. Not usable: "string"',
      '"pattern" is left out. Not usable: "strings", "keep"',
      '"half" is left out. Not usable: "block"',
      '"odd" is left out. Not usable: "strings"',
    ]);
  });

  it.each([[undefined], [null], ['a'], [[]]])('is unknown for %j', (value) => {
    expect(read(value)).toEqual({ languages: [], problems: [] });
  });
});
