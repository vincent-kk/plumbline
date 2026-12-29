import { TestRepository } from '#tools/__tests__/helpers/testRepository';

/** How a random history treats the names of its files. */
export type HistoryKind = 'ordinary' | 'extreme';

/** The files of a commit: by a number that a file keeps for good, its path and its lines. */
type Files = ReadonlyMap<
  number,
  { readonly path: string; readonly lines: readonly string[] }
>;

/** Numbers from 0 to 1, the same ones for a seed each time. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

/**
 * Makes a repository of about a hundred commits in one call of git: branches that change, rename, add and delete files, and
 * merges of them. In an ordinary one a merge keeps the newer name. In an extreme one it takes any of the two, and files are
 * renamed and deleted all the time, so that names come back and the sides disagree.
 * @returns The repository, which the caller disposes.
 */
export function randomHistory(
  kind: HistoryKind,
  seed: number,
  commits = 100,
): TestRepository {
  const random = createRandom(seed);
  const pick = <T>(all: readonly T[]) =>
    all[Math.floor(random() * all.length)] as T;
  const isExtreme = kind === 'extreme';
  const chances = isExtreme
    ? { rename: 0.3, add: 0.05, remove: 0.05 }
    : { rename: 0.1, add: 0.15, remove: 0 };
  const output: string[] = [];
  let [mark, names, ids, time] = [0, 0, 0, 1_767_225_600];
  const newPath = () => `${pick(['', 'src/', 'lib/a/'])}f${(names += 1)}.txt`;
  const newFile = () => ({
    path: newPath(),
    lines: Array.from({ length: 12 }, (_, at) => `file ${names} line ${at}`),
  });
  const data = (text: string) => `data ${Buffer.byteLength(text)}\n${text}\n`;
  const write = (files: Files, parents: readonly number[]) => {
    mark += 1;
    // Some commits seem older than their parents, as from a machine whose clock is wrong.
    time += pick([60, 60, 60, -30, 600]);
    const who = `A ${mark % 4} <a@example.invalid> ${time} +0000`;
    output.push(
      `commit refs/heads/work\nmark :${mark}\nauthor ${who}\ncommitter ${who}\n`,
      data(`Commit ${mark}`),
      ...parents.map((one, at) => `${at === 0 ? 'from' : 'merge'} :${one}\n`),
      'deleteall\n',
      ...[...files.values()].flatMap(({ path, lines }) => [
        `M 100644 inline ${path}\n`,
        data(`${lines.join('\n')}\n`),
      ]),
    );
    return { mark, files };
  };
  const numberOf = (path: string) => Number(/f(\d+)/.exec(path)?.[1]);
  const merged = (ours: Files, theirs: Files): Files => {
    const all = new Map([...theirs, ...ours]);
    for (const [id, own] of ours) {
      const other = theirs.get(id) ?? own;
      const newer =
        numberOf(own.path) > numberOf(other.path) ? own.path : other.path;
      const path = isExtreme ? pick([own.path, other.path]) : newer;
      const half = own.lines.length / 2;
      const lines = [...own.lines.slice(0, half), ...other.lines.slice(half)];
      all.set(id, { path, lines });
    }
    return all;
  };
  const changed = (old: Files): Files => {
    const files = new Map(old);
    const [id, file] = pick([...files]);
    const roll = random();
    const { rename, add, remove } = chances;
    const lines = file.lines.with(
      Math.floor(random() * file.lines.length),
      `edit ${mark}`,
    );
    if (roll < rename) {
      files.set(id, {
        path: newPath(),
        lines: random() < 0.5 ? lines : file.lines,
      });
    } else if (roll < rename + add) {
      files.set((ids += 1), newFile());
    } else if (roll < rename + add + remove && files.size > 1) {
      files.delete(id);
    } else {
      files.set(id, { ...file, lines });
    }
    return files;
  };
  const start = new Map(
    Array.from({ length: 5 }, () => [(ids += 1), newFile()] as const),
  );
  const heads = [write(start, [])];
  while (mark < commits || heads.length > 1) {
    const at = mark < commits ? Math.floor(random() * heads.length) : 0;
    const head = heads[at] as (typeof heads)[number];
    const roll = mark < commits ? random() : 0.2;
    if (roll < 0.12 && heads.length < 4) {
      heads.push(head);
    } else if (roll < 0.3 && heads.length > 1) {
      const from = (at + 1) % heads.length;
      const other = heads[from] as (typeof heads)[number];
      heads[at] =
        other.mark === head.mark
          ? head
          : write(merged(head.files, other.files), [head.mark, other.mark]);
      if (random() < 0.6 || mark >= commits) {
        heads.splice(from, 1);
      }
    } else {
      heads[at] = write(changed(head.files), [head.mark]);
    }
  }
  const last = heads[0]?.mark ?? mark;
  output.push(`reset refs/heads/main\nfrom :${last}\n\n`);
  const repository = TestRepository.create();
  repository.run(['fast-import', '--quiet', '--force'], {
    input: output.join(''),
  });
  repository.run(['reset', '-q', '--hard', 'main']);
  return repository;
}
