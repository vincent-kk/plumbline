// filid:contract AC-git-hostile-commands
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { needs } from '#tools/__tests__/helpers/needs';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import type { GitRunner } from '../../types/gitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { baseRepository, F_EDITS } from './helpers/baseRepository';
import { blameMapping } from './helpers/blameMapping';
import { fileText } from './helpers/fileText';
import type { Pass } from './helpers/hostileEvents';
import {
  hostileSettings,
  type HostileSettings,
} from './helpers/hostileSettings';
import { numberedLines } from './helpers/numberedLines';
import { setHostileConfig } from './helpers/setHostileConfig';

const LIST_DIFF = [
  'diff',
  '--name-only',
  '-z',
  '--no-relative',
  '--no-renames',
  '--no-ext-diff',
];
const LIST_LOG = [
  'log',
  '--format=',
  '--name-only',
  '-z',
  '--no-relative',
  '--no-renames',
  '--no-ext-diff',
  '--diff-merges=separate',
  '--no-show-signature',
];
const names = (bytes: Buffer | Uint8Array) =>
  Buffer.from(bytes)
    .toString()
    .split('\0')
    .map((name) => name.replace(/^\n+/, ''))
    .filter(Boolean);

describe.each<Pass>(['repo', 'global'])(
  'listing, key and chain commands, %s pass',
  (pass) => {
    let settings: HostileSettings;
    let runner: GitRunner;
    let hostileEnv: Record<string, string>;
    beforeAll(() => {
      settings = hostileSettings();
      hostileEnv =
        pass === 'global' ? { GIT_CONFIG_GLOBAL: settings.globalConfig } : {};
      runner = createGitRunner({
        environment: isolatedEnvironment(hostileEnv),
        processorCount: 4,
      });
    });
    afterAll(() => settings.dispose());
    const text = async (root: string, args: string[]) => {
      const result = await runner.run({ root }, args);
      if (!result.ok) {
        throw new Error(`${args.join(' ')}: ${result.error.kind}`);
      }
      return Buffer.from(result.value);
    };

    it('diffMerges: the change listing sees F changed by merges under log.diffMerges=combined', async () => {
      const repository = TestRepository.create();
      try {
        const f = numberedLines();
        repository.write('F', fileText(f));
        const b0 = repository.commit('base');
        repository.run(['checkout', '-q', '-b', 'b1']);
        repository.write('F', fileText(f, { 5: 'same edit 5' }));
        repository.commit('b1 edit 5');
        repository.run(['checkout', '-q', '-b', 'b2', b0]);
        repository.write('F', fileText(f, { 5: 'same edit 5' }));
        const b2 = repository.commit('b2 same edit 5');
        repository.run(['checkout', '-q', 'b1']);
        repository.tick();
        repository.run([
          'merge',
          '--no-ff',
          '-q',
          '-m',
          'A merge b2 into b1',
          'b2',
        ]);
        const a = repository.head();
        repository.run(['checkout', '-q', '-b', 'y', b0]);
        repository.write('o.txt', 'y\n');
        const y = repository.commit('y unrelated');
        repository.run(['checkout', '-q', 'b1']);
        repository.tick();
        repository.run([
          'merge',
          '--no-ff',
          '-q',
          '-m',
          'M1 merge y keeping y F',
          'y',
        ]);
        repository.run(['checkout', y, '--', 'F']);
        repository.tick();
        repository.run(['commit', '-q', '--amend', '--no-edit']);
        repository.run(['checkout', '-q', '-b', 'z', b2]);
        repository.write('o2.txt', 'z\n');
        const z = repository.commit('z unrelated');
        repository.run(['checkout', '-q', 'b1']);
        repository.tick();
        repository.run([
          'merge',
          '--no-ff',
          '-q',
          '-m',
          'M2 merge z taking z F',
          'z',
        ]);
        repository.run(['checkout', z, '--', 'F']);
        repository.tick();
        repository.run(['commit', '-q', '--amend', '--no-edit']);
        const b = repository.head();
        setHostileConfig({ repository, file: 'F', dispose: () => {} }, pass, {
          'log.diffMerges': 'combined',
        });

        expect(
          names(await text(repository.root, [...LIST_DIFF, a, b])),
        ).not.toContain('F');
        expect(
          names(await text(repository.root, [...LIST_LOG, `${a}...${b}`])),
        ).toContain('F');
        const keyA = (
          await text(repository.root, ['rev-list', '-1', a, '--', 'F'])
        )
          .toString()
          .trim();
        const keyB = (
          await text(repository.root, ['rev-list', '-1', b, '--', 'F'])
        )
          .toString()
          .trim();
        expect(keyA).not.toBe(keyB);
        const plain = repository.run(
          ['log', '-m', '--format=', '--name-only', '-z', `${a}...${b}`],
          { env: hostileEnv },
        );
        expect(names(plain.stdout)).not.toContain('F');
      } finally {
        repository.dispose();
      }
    });

    it('relative: diff.relative=true from a subfolder does not hide top-level changes', async () => {
      const repository = TestRepository.create();
      try {
        repository.write('top.txt', 'a\n');
        repository.write('sub/s.txt', 's\n');
        const a = repository.commit('c1');
        repository.write('top.txt', 'b\n');
        const b = repository.commit('c2 edit top.txt');
        setHostileConfig(
          { repository, file: 'top.txt', dispose: () => {} },
          pass,
          { 'diff.relative': 'true' },
        );
        const sub = path.join(repository.root, 'sub');
        expect(names(await text(sub, [...LIST_DIFF, a, b]))).toEqual([
          'top.txt',
        ]);
        expect(names(await text(sub, [...LIST_LOG, `${a}...${b}`]))).toEqual([
          'top.txt',
        ]);
        const plain = repository.run(['diff', '--name-only', '-z', a, b], {
          cwd: sub,
          env: hostileEnv,
        });
        expect(names(plain.stdout)).toEqual([]);
      } finally {
        repository.dispose();
      }
    });

    needs('anyName').it(
      'literalPathspec: the key of a path with glob characters names that path only',
      async () => {
        const repository = TestRepository.create();
        try {
          repository.write('a*', fileText(numberedLines()));
          repository.write('ab', fileText(numberedLines('b')));
          const c1 = repository.commit('c1 add a* and ab');
          repository.write('ab', fileText(numberedLines('b'), { 2: 'c2 2' }));
          const c2 = repository.commit('c2 edit ab');
          expect(
            (
              await text(repository.root, [
                'rev-list',
                '-1',
                'HEAD',
                '--',
                'a*',
              ])
            )
              .toString()
              .trim(),
          ).toBe(c1);
          expect(
            repository.text(['rev-list', '-1', 'HEAD', '--', 'a*'], {
              env: hostileEnv,
            }),
          ).toBe(c2);
        } finally {
          repository.dispose();
        }
      },
    );

    it('graftCommands: chain and key ignore a replace graft', async () => {
      const { repository, commits } = baseRepository();
      try {
        repository.run(['replace', '--graft', commits.c4, commits.c1]);
        const chain = (
          await text(repository.root, ['rev-list', '--first-parent', 'HEAD'])
        ).toString();
        expect(chain).toContain(commits.c3);
        expect(
          (await text(repository.root, ['rev-list', '-1', 'HEAD', '--', 'U']))
            .toString()
            .trim(),
        ).toBe(commits.c3);
        expect(
          repository.text(['rev-list', '--first-parent', 'HEAD'], {
            env: hostileEnv,
          }),
        ).not.toContain(commits.c3);
      } finally {
        repository.dispose();
      }
    });

    it('formats: --incremental and --contents agree with --porcelain', async () => {
      const { repository } = baseRepository();
      try {
        setHostileConfig({ repository, file: 'F', dispose: () => {} }, pass, {
          'diff.algorithm': 'histogram',
          'blame.showRoot': 'true',
          'core.quotePath': 'false',
          'i18n.logOutputEncoding': 'ISO-8859-1',
        });
        const porcelain = blameMapping(
          await text(repository.root, [
            'blame',
            '--porcelain',
            'HEAD',
            '--',
            'F',
          ]),
        );
        const incremental = blameMapping(
          await text(repository.root, [
            'blame',
            '--incremental',
            'HEAD',
            '--',
            'F',
          ]),
        );
        expect(incremental).toBe(porcelain);
        const unsaved = path.join(repository.sibling('unsaved'), 'F');
        fs.mkdirSync(path.dirname(unsaved), { recursive: true });
        fs.writeFileSync(
          unsaved,
          fileText(numberedLines(), { ...F_EDITS, 12: 'unsaved 12' }),
        );
        const contents = blameMapping(
          await text(repository.root, [
            'blame',
            '--porcelain',
            '--contents',
            unsaved,
            'HEAD',
            '--',
            'F',
          ]),
        );
        const withoutLine12 = (mapping: string) =>
          mapping
            .split('\n')
            .filter((row) => row.split(' ')[2] !== '12')
            .join('\n');
        expect(withoutLine12(contents)).toBe(withoutLine12(porcelain));
        expect(contents.split('\n')[11]).toMatch(/^0{40} /);
      } finally {
        repository.dispose();
      }
    });

    it('fsmonitor: the files in conflict are listed without a program, and the index stays', async () => {
      const repository = TestRepository.create();
      try {
        for (const name of ['F', 'tidy.txt']) {
          repository.write(name, 'one\n');
        }
        repository.commit('One');
        repository.run(['checkout', '-q', '-b', 'side']);
        repository.write('F', 'side\n');
        repository.commit('Side');
        repository.run(['checkout', '-q', 'main']);
        repository.write('F', 'main\n');
        repository.commit('Main');
        repository.run(['merge', '-q', 'side'], { allowFail: true });
        setHostileConfig(
          { repository, file: 'F', dispose: () => {} },
          pass,
          settings.keys,
        );
        const started = path.join(repository.root, '.git/started');
        const script = path.join(repository.root, '.git/hooks/program');
        fs.mkdirSync(path.dirname(script), { recursive: true });
        fs.writeFileSync(script, `#!/bin/sh\necho x >> '${started}'\n`, {
          mode: 0o755,
        });
        fs.copyFileSync(
          script,
          path.join(path.dirname(script), 'post-index-change'),
        );
        repository.run(['config', 'core.fsmonitor', script]);
        const index = path.join(repository.root, '.git/index');
        fs.utimesSync(path.join(repository.root, 'tidy.txt'), 1, 1);
        const before = fs.readFileSync(index);
        const listed = await text(repository.root, [
          'ls-files',
          '--unmerged',
          '-z',
        ]);
        expect(names(listed).map((one) => one.split(/[ \t]/).slice(2))).toEqual(
          [1, 2, 3].map((side) => [String(side), 'F']),
        );
        expect(fs.existsSync(started)).toBe(false);
        expect(fs.readFileSync(index).equals(before)).toBe(true);
        // git starts it by itself, without the environment and the pins of this layer.
        repository.run(['status'], {
          env: { ...hostileEnv, GIT_OPTIONAL_LOCKS: '1' },
        });
        expect(fs.existsSync(started)).toBe(true);
      } finally {
        repository.dispose();
      }
    });

    it('mailmap: the author lookup with --no-mailmap returns the recorded names', async () => {
      const { repository } = baseRepository();
      try {
        repository.write(
          '.mailmap',
          'Worktree Mapped <wt@example.invalid> <author@example.invalid>\n',
        );
        setHostileConfig({ repository, file: 'F', dispose: () => {} }, pass, {
          'log.mailmap': 'true',
          'mailmap.file': settings.mailmap,
        });
        const commits = `${repository.text(['rev-list', 'HEAD'])}\n`;
        const lookup = await runner.run(
          { root: repository.root },
          [
            'log',
            '--no-walk=unsorted',
            '--no-mailmap',
            '--encoding=UTF-8',
            '--format=%H%x00%an%x00%ae%x00%at%x00%s',
            '--stdin',
          ],
          { stdin: Buffer.from(commits) },
        );
        const authors = lookup.ok
          ? new Set(
              Buffer.from(lookup.value)
                .toString()
                .split('\n')
                .filter(Boolean)
                .map((line) => line.split('\0')[1]),
            )
          : undefined;
        expect(authors).toEqual(new Set(['Synthetic Author']));
        const mapped = repository.text(['log', '-1', '--format=%aN'], {
          env: hostileEnv,
        });
        expect(mapped).not.toBe('Synthetic Author');
      } finally {
        repository.dispose();
      }
    });
  },
);
