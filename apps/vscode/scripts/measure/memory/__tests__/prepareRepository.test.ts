import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isolatedEnvironment } from '@plumbline/tools/src/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { prepareRepository } from '../lib/prepareRepository';

describe('the repository for the memory', () => {
  let folder: string;
  beforeAll(() => {
    folder = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-memory-')),
    );
  });
  afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));
  const prepared = (name: string, source?: string) => {
    const own = path.join(folder, name);
    fs.mkdirSync(own);
    const plan = prepareRepository(own, isolatedEnvironment(), source);
    const text = (...args: string[]) =>
      execFileSync('git', args, { cwd: plan.root, encoding: 'utf8' }).trim();
    return { plan, text };
  };

  it('has files, pull requests and a branch behind when it is made up', () => {
    const { plan, text } = prepared('made');
    expect(Number(text('rev-list', '--count', 'HEAD'))).toBeGreaterThan(12_000);
    expect(text('status', '--porcelain')).toBe('');
    expect(text('for-each-ref', '--format=%(refname:short)')).toBe(
      `main\n${plan.side}`,
    );
    expect(plan.files.length).toBeGreaterThan(400);
    expect(plan.pulls).toHaveLength(12);
    const [pull] = plan.pulls;
    expect(pull?.files).toBe(
      text('diff', '--name-only', pull!.base, pull!.head).split('\n').length,
    );
  });

  it('is a copy that shares no file with its source and does not lead back', () => {
    const source = TestRepository.create();
    try {
      for (let at = 0; at < 40; at++) {
        source.write('a.txt', `${at}\n`.repeat(600));
        source.write('b.txt', `${at}\n`.repeat(600));
        source.commit(`Change ${at}`);
      }
      const times = () =>
        fs
          .readdirSync(source.root, { recursive: true })
          .map((name) => fs.statSync(path.join(source.root, String(name))))
          .map(({ ino, mtimeMs, nlink, size }) => [ino, mtimeMs, nlink, size]);
      const before = times();
      const { plan, text } = prepared('copied', source.root);
      expect(times()).toEqual(before);
      expect(plan.files).toEqual(['a.txt', 'b.txt']);
      expect(text('config', '--get-regexp', '^remote')).not.toContain(
        source.root,
      );
    } finally {
      source.dispose();
    }
  });
});
