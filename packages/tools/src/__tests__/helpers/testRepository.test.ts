// filid:contract AC-tools-test-repository
import * as fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestRepository } from './testRepository';

describe('TestRepository', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('commits with the synthetic identity and a date one minute per commit', () => {
    const repository = TestRepository.create();
    try {
      repository.write('a.txt', 'one\n');
      const first = repository.commit('first');
      repository.write('a.txt', 'two\n');
      repository.commit('second');
      expect(
        repository.text(['log', '-1', '--format=%an <%ae> %at', first]),
      ).toBe(
        `Synthetic Author <author@example.invalid> ${Date.UTC(2026, 0, 1) / 1000 + 60}`,
      );
      expect(repository.text(['log', '-1', '--format=%at'])).toBe(
        `${Date.UTC(2026, 0, 1) / 1000 + 120}`,
      );
    } finally {
      repository.dispose();
    }
  });

  it('ignores GIT_* variables inherited from the test process', () => {
    const inherited = process.env.GIT_DIR;
    process.env.GIT_DIR = '/nonexistent/plumbline-hostile';
    const repository = TestRepository.create();
    try {
      repository.write('a.txt', 'one\n');
      expect(repository.commit('first')).toMatch(/^[0-9a-f]{40}$/);
    } finally {
      repository.dispose();
      if (inherited === undefined) {
        delete process.env.GIT_DIR;
      } else {
        process.env.GIT_DIR = inherited;
      }
    }
  });

  it('opens no editor of the user, and the one that a test names', () => {
    const repository = TestRepository.create();
    try {
      repository.write('a.txt', 'one\n');
      repository.commit('first');
      const editor = repository.sibling('editor');
      const opened = repository.sibling('opened');
      const script = `#!/bin/sh\necho x >> '${opened}'\n`;
      fs.writeFileSync(editor, script, { mode: 0o755 });
      vi.stubEnv('EDITOR', editor);
      vi.stubEnv('VISUAL', editor);
      // git looks at `VISUAL` only in a terminal that can show it.
      for (const TERM of ['xterm', 'dumb']) {
        repository.run(['commit', '-q', '--amend'], { env: { TERM } });
      }
      expect(fs.existsSync(opened)).toBe(false);
      const named = ['-c', `core.editor=${editor}`];
      repository.run([...named, 'commit', '-q', '--amend']);
      expect(fs.existsSync(opened)).toBe(true);
    } finally {
      repository.dispose();
    }
  });

  it('ends a git that waits, and names it, also where a failure is allowed', () => {
    const repository = TestRepository.create();
    try {
      repository.write('a.txt', 'one\n');
      repository.commit('first');
      const waits = ['-c', 'core.editor=sleep 5; :', 'commit', '-q', '--amend'];
      for (const allowFail of [false, true]) {
        expect(() =>
          repository.run(waits, { allowFail, limitMs: 500 }),
        ).toThrow(/^git .*commit -q --amend was ended after 0\.5 s/);
      }
      // Where git ends in time, its own end is told.
      const missing = ['rev-parse', '-q', '--verify', 'missing'];
      expect(repository.run(missing, { allowFail: true }).code).toBe(1);
    } finally {
      repository.dispose();
    }
  });

  it('removes the temporary folder with its siblings on dispose', () => {
    const repository = TestRepository.create();
    repository.write('a.txt', 'one\n');
    repository.commit('first');
    repository.run([
      'clone',
      '-q',
      repository.root,
      repository.sibling('clone'),
    ]);
    const clone = repository.adopt('clone');
    expect(clone.head()).toBe(repository.head());
    repository.dispose();
    expect(fs.existsSync(repository.root)).toBe(false);
    expect(fs.existsSync(clone.root)).toBe(false);
  });
});
