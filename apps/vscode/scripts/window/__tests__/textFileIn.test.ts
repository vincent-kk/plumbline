import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { textFileIn } from '../textFileIn.mjs';

describe('the file that a window opens to measure a repository', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const found = () =>
    path.relative(
      fs.realpathSync(repository.root),
      fs.realpathSync(textFileIn(repository.root)),
    );

  it('is a text that git follows, at the top when there is one', () => {
    repository.write('.DS_Store', 'a\0b\n');
    repository.write('inside/small.txt', 'a\n');
    repository.commit('One');
    repository.write('notes.txt', 'nobody follows it\n');
    expect(found()).toBe(path.join('inside', 'small.txt'));
    repository.write('long.md', 'long\n'.repeat(9));
    repository.write('short.md', 'short\n');
    repository.commit('Two');
    expect(found()).toBe('short.md');
  });

  it('is refused where there is none', () => {
    expect(() => textFileIn(repository.root)).toThrow('no text file');
    expect(() => textFileIn('/')).toThrow('no repository');
  });
});
