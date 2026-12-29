// filid:contract AC-extension-review-filters
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pullFixture } from '@plumbline/core/src/features/pull-request/diff/__tests__/helpers/pullFixture';
import { visibleFiles } from '@plumbline/core/features/pull-request/diff';
import { countingRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { readReviewFilters } from '../lib/settings/readReviewFilters';

const read = (value: unknown) =>
  readReviewFilters({
    get: (key) => (key === 'pullRequest.filters' ? value : undefined),
  });

/** The default of the setting, as the manifest has it. */
const readDefaults = () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8'),
  );
  const properties = Object.assign(
    {},
    ...manifest.contributes.configuration.map(
      (group: { properties: object }) => group.properties,
    ),
  );
  return read(properties['plumbline.pullRequest.filters'].default);
};

describe('the filters of the reviewer', () => {
  it('hide by comments only when told so, with rules or without', () => {
    expect(
      read({
        a: { hideCommentOnly: true },
        b: { exclude: ['*.md'], hideCommentOnly: true },
        c: { exclude: ['*.md'], hideCommentOnly: 'yes' },
        d: { hideCommentOnly: false },
      }),
    ).toEqual([
      { name: 'a', exclude: [], hideCommentOnly: true },
      { name: 'b', exclude: ['*.md'], hideCommentOnly: true },
      { name: 'c', exclude: ['*.md'] },
    ]);
  });

  it('are those with a list of rules, by name and in order', () => {
    expect(
      read({
        'Hide b': { exclude: ['*.md', 7, 'docs'] },
        'Hide a': { exclude: [] },
        removed: null,
        wrong: { exclude: '*.md' },
        text: '*.md',
      }),
    ).toEqual([
      { name: 'Hide b', exclude: ['*.md', 'docs'] },
      { name: 'Hide a', exclude: [] },
    ]);
  });

  it.each([[undefined], [null], ['*.md'], [['*.md']]])(
    'are none for %j',
    (value) => {
      expect(read(value)).toEqual([]);
    },
  );

  it('of the manifest hide tests, docs and changes of comments', () => {
    expect(readDefaults()).toEqual([
      {
        name: 'Hide tests',
        exclude: [
          ...['**/*.test.*', '**/*.spec.*', '**/*_test.go', '**/__tests__/**'],
          ...['**/test/**', '**/tests/**', '**/Tests/**', '**/src/*Test/**'],
          ...['**/testdata/**', '**/*_test.py', '**/test_*.py'],
          ...['**/*_test.dart', '**/*_spec.rb'],
          ...['**/*{Test,Tests}.{java,kt,cs}', '**/*Tests.swift'],
        ],
      },
      {
        name: 'Hide docs',
        exclude: ['**/*.md', '**/docs/**', '**/*.{mdx,rst,adoc}', '**/doc/**'],
      },
      { name: 'Hide comment-only changes', exclude: [], hideCommentOnly: true },
    ]);
  });

  it('of the manifest hide by git the tests and docs of many languages, and nothing that only looks like them', async () => {
    const tests = [
      ...['web/a.test.ts', 'web/a.spec.js', 'web/__tests__/b.ts'],
      ...['go/a_test.go', 'go/testdata/in.txt', 'py/a_test.py', 'py/test_a.py'],
      ...[
        'jvm/src/test/java/Helper.java',
        'jvm/AppTest.java',
        'jvm/AppTests.kt',
      ],
      ...[
        'app/src/androidTest/Screen.kt',
        'net/AppTests.cs',
        'net/Tests/Base.cs',
      ],
      ...['swift/AppTests.swift', 'rust/tests/run.rs', 'ruby/a_spec.rb'],
      'dart/a_test.dart',
    ];
    const docs = [
      ...['a.md', 'b.mdx', 'sub/c.rst', 'sub/d.adoc'],
      ...['docs/e.png', 'sub/doc/f.txt'],
    ];
    const others = [
      ...['jvm/Contest.java', 'jvm/Latest.kt', 'net/Attestation.cs'],
      ...['py/latest.py', 'py/contest.py', 'go/latest.go', 'ruby/spec.rb'],
      ...['swift/Contests.swift', 'rust/attest.rs', 'src/latest/a.ts'],
    ];
    const made = pullFixture();
    const { server } = made;
    server.write('before', 'x\n');
    const commit = server.commit('Before');
    const all = [...tests, ...docs, ...others];
    all.forEach((name) => {
      fs.mkdirSync(path.dirname(path.join(server.root, name)), {
        recursive: true,
      });
      server.write(name, 'x\n');
    });
    const head = server.commit('After');
    const base = { name: 'main', commit };
    const { opened } = await made.open([made.facts({ base, head })]);
    const hidden = async (filter: string) => {
      const rules = readDefaults().find(({ name }) => name === filter)?.exclude;
      if (!opened.ok || rules === undefined) {
        return undefined;
      }
      const { runner } = countingRunner();
      const { wt } = made.pull;
      const seen = await visibleFiles(runner, wt, opened.value, rules);
      const kept = seen.ok ? seen.value.map((file) => file.path) : [];
      return all.filter((name) => !kept.includes(name));
    };
    const found = [await hidden('Hide tests'), await hidden('Hide docs')];
    made.dispose();
    expect(found).toEqual([tests, docs]);
  });
});
