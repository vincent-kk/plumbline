// filid:contract AC-repo-file-mark
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readFileMark } from '../lib/fileMark/readFileMark';
import { untilNextStep } from './helpers/untilNextStep';

let repository: TestRepository;
beforeEach(() => (repository = TestRepository.create()));
afterEach(() => repository.dispose());

it('is another one after a write of the same length and after another file took the place, and none without a file', async () => {
  const file = path.join(repository.root, 'a.txt');
  const other = path.join(repository.root, 'b.txt');
  expect(await readFileMark(file)).toBeUndefined();
  repository.write('a.txt', 'one');
  const { atime, mtime } = fs.statSync(file);
  const marks = [await readFileMark(file)];
  expect(await readFileMark(file)).toBe(marks[0]);
  repository.write('a.txt', 'two');
  fs.utimesSync(file, atime, new Date(mtime.getTime() + 5));
  marks.push(await readFileMark(file));
  // As a program does that writes beside a file and renames, and keeps its time.
  repository.write('b.txt', 'two');
  fs.utimesSync(other, atime, new Date(mtime.getTime() + 5));
  fs.renameSync(other, file);
  marks.push(await readFileMark(file));
  repository.write('a.txt', 'three');
  fs.utimesSync(file, atime, new Date(mtime.getTime() + 5));
  marks.push(await readFileMark(file));
  // The time is that of before the write, and only when the file was changed tells of it.
  await untilNextStep(file, other);
  repository.write('a.txt', 'three'.toUpperCase());
  fs.utimesSync(file, atime, new Date(mtime.getTime() + 5));
  marks.push(await readFileMark(file));
  expect(new Set(marks).size).toBe(5);
});
