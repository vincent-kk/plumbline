// filid:contract AC-pr-diff-filters
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countingRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { expandBraces } from '../lib/filters/expandBraces';
import { visibleFiles } from '../lib/filters/visibleFiles';
import type { PullDiff } from '../types/pullDiff';
import { pullFixture } from './helpers/pullFixture';

describe('the files that rules leave', () => {
  let made: ReturnType<typeof pullFixture>;
  let diff: PullDiff;
  const diffTo = async (head: string, commit: string) => {
    const base = { name: 'main', commit };
    const { opened } = await made.open([made.facts({ base, head })]);
    if (!opened.ok) {
      throw new Error(opened.error.kind);
    }
    return opened.value;
  };
  beforeEach(async () => {
    made = pullFixture();
    const { server } = made;
    server.write('src/old.test.ts', 'same\n'.repeat(9));
    server.write('docs/gone.md', 'gone\n');
    // Like the renamed file, but not the one it was renamed from.
    server.write('docs/like.md', `${'same\n'.repeat(9)}more\n`);
    const commit = server.commit('Before');
    fs.mkdirSync(path.join(server.root, 'lib'));
    server.run(['mv', 'src/old.test.ts', 'lib/new.ts']);
    server.run(['rm', '-q', '-r', 'docs']);
    server.write('src/docs/deep.md', 'x\n');
    server.write('top.md', 'x\n');
    diff = await diffTo(server.commit('After'), commit);
  });
  afterEach(() => made.dispose());

  const DOCS = ['docs/gone.md', 'docs/like.md'];
  const UNSUPPORTED = { kind: 'rule-unsupported' };
  const ALL = [...DOCS, 'lib/new.ts', 'src/docs/deep.md', 'top.md'];
  const left = async (...rules: string[]) => {
    const { runner } = countingRunner();
    const seen = await visibleFiles(runner, made.pull.wt, diff, rules);
    return seen.ok ? seen.value.map((file) => file.path) : seen.error;
  };

  it('keep a renamed file by its new name, as a renamed file', async () => {
    expect(await left()).toEqual(ALL);
    expect(await left('**/*.test.ts')).toEqual(ALL);
    const { runner } = countingRunner();
    const seen = await visibleFiles(runner, made.pull.wt, diff, ['*.test.ts']);
    expect(seen.ok && seen.value[2]).toMatchObject({
      status: 'renamed',
      oldPath: 'src/old.test.ts',
      additions: 0,
    });
    const others = ALL.filter((name) => name !== 'lib/new.ts');
    expect(await left('lib/**')).toEqual(others);
    expect(await left('lib/**', '**/*.test.ts')).toEqual(others);
  });

  it('drop a deleted file by its old name, and may be none', async () => {
    expect(await left('docs/**')).toEqual(ALL.slice(2));
    expect(await left('**')).toEqual([]);
  });

  it('hold in every folder without a slash, and at the top with one', async () => {
    expect(await left('*.md')).toEqual(['lib/new.ts']);
    expect(await left('/*.md')).toEqual(ALL.slice(0, 4));
    expect(await left(' docs/** ')).toEqual(ALL.slice(2));
    expect(await left('', ' ', '/')).toEqual(ALL);
  });

  it('take a name for files and folders of that name', async () => {
    const outside = ['lib/new.ts', 'top.md'];
    for (const rule of ['docs', 'docs/']) {
      expect(await left(rule), rule).toEqual(outside);
    }
    expect(await left('/docs')).toEqual(ALL.slice(2));
    expect(await left('./docs/')).toEqual(ALL.slice(2));
    expect(await left('src/docs')).toEqual([...DOCS, ...outside]);
  });

  it('take the name of a folder below a pattern for what is inside', async () => {
    const deep = ALL.filter((name) => name !== 'src/docs/deep.md');
    for (const rule of ['*/docs', 'src/**/docs/', '/sr?/docs']) {
      expect(await left(rule), rule).toEqual(deep);
    }
    expect(await left('**/docs')).toEqual(['lib/new.ts', 'top.md']);
    expect(await left('src/*')).toEqual(ALL);
  });

  it('take braces for a choice, each a rule of its own', async () => {
    expect(await left('*.{md,txt}')).toEqual(['lib/new.ts']);
    expect(await left('{docs/**,to{p}.{md,x}}')).toEqual(UNSUPPORTED);
    expect(await left('{docs/**,top.md}')).toEqual(ALL.slice(2, 4));
    expect(await left('/{to,x}p.{x,md}')).toEqual(ALL.slice(0, 4));
    expect(await left('/{\\,top,x}.md')).toEqual(ALL);
    expect(await left('/{top}.md')).toEqual(ALL.slice(0, 4));
    expect(await left('/{to,}{p,}.md')).toEqual(ALL.slice(0, 4));
    expect(await left('\\{docs,top.md\\}')).toEqual(ALL);
  });

  it('take a brace or a comma after a backslash for that letter, in a name of git too', async () => {
    // Git for Windows takes every backslash of a path for the end of a folder.
    for (const [rule, globs] of [
      [String.raw`\{a\,b\}.md`, ['{a,b}.md']],
      [String.raw`\{{a\,b,c}\}`, ['{a,b}', '{c}']],
      [String.raw`\*.{a,b}`, [String.raw`\*.a`, String.raw`\*.b`]],
      [String.raw`\\{a,b}`, [String.raw`\\a`, String.raw`\\b`]],
    ] as const) {
      expect(expandBraces(rule), rule).toEqual(globs);
    }
    const { server } = made;
    const before = server.head();
    server.write('{a,b}.md', 'x\n');
    server.write('{docs}/in.md', 'x\n');
    diff = await diffTo(server.commit('Braces'), before);
    expect(await left()).toEqual(['{a,b}.md', '{docs}/in.md']);
    expect(await left(String.raw`\{a\,b\}.md`)).toEqual(['{docs}/in.md']);
    expect(await left(String.raw`/\{docs\}`)).toEqual(['{a,b}.md']);
  });

  it('are not judged by a rule that would hide nothing without a word', async () => {
    const two = '{a,b}';
    const many = `{${','.repeat(64)}}`;
    expect(await left(`${two.repeat(5)}{a,b}`)).toEqual(ALL);
    const unusable = [
      ...['!docs', ' !docs', '{!docs,x}', '{a,{b,c}}', '{a,b', 'a}'],
      ...[two.repeat(7), two.repeat(60), many, 'a\0b', `${'\\a'.repeat(60)}{`],
    ];
    for (const rule of unusable) {
      expect(await left('*.md', rule), rule).toEqual(UNSUPPORTED);
    }
  });

  it('are judged without a fetch', async () => {
    made.dispose();
    made = pullFixture(['--filter=tree:0']);
    const { clone, head, start } = made;
    clone.run(['fetch', '-q', '--filter=tree:0', 'origin', head]);
    const folder = path.join(clone.root, '.git/objects/pack');
    const before = fs.readdirSync(folder);
    diff = { ...diff, base: start, facts: made.facts() };
    expect(await left('*.md')).toEqual({
      kind: 'git',
      reason: 'data-not-fetched',
    });
    expect(fs.readdirSync(folder)).toEqual(before);
  });

  it('are not all hidden by a rule that comes to nothing', async () => {
    for (const rule of ['.', './', 'x/..', 'docs/../', '//']) {
      expect(await left(rule), rule).toEqual(ALL);
    }
  });

  it('are not judged by a rule that git refuses', async () => {
    for (const rule of ['../x', '..', 'x/../../y']) {
      expect(await left(rule), rule).toEqual({ kind: 'rule-refused' });
    }
  });

  it('do not blame the rule when the commits are gone', async () => {
    made.clone.run(['reflog', 'expire', '--expire=all', '--all']);
    made.clone.run(['gc', '-q', '--prune=now']);
    expect(await left('*.md')).toEqual({ kind: 'git', reason: 'fatal' });
  });

  it('are not judged after a cancel', async () => {
    const { runner } = countingRunner();
    expect(
      await visibleFiles(
        runner,
        made.pull.wt,
        diff,
        ['*.md'],
        AbortSignal.abort(),
      ),
    ).toEqual({ ok: false, error: { kind: 'cancelled' } });
  });
});
