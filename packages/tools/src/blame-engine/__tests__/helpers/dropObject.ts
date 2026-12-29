import * as fs from 'node:fs';
import * as path from 'node:path';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';

/**
 * Makes a repository lack one object: packs every other object it has into one pack and
 * removes the old ones. A partial clone's new pack is a promisor pack, as a fetch leaves.
 * @param id - The object to lose; the repository need not have it.
 */
export function dropObject(
  repository: TestRepository,
  id: string,
  isPartialClone: boolean,
): void {
  const objects = path.join(repository.root, '.git', 'objects');
  const packs = path.join(objects, 'pack');
  const kept = repository
    .text([
      '--no-lazy-fetch',
      'cat-file',
      '--batch-all-objects',
      '--batch-check=%(objectname)',
    ])
    .split('\n')
    .filter((name) => name !== id);
  const old = fs.readdirSync(packs);
  const pack = repository.text(
    ['--no-lazy-fetch', 'pack-objects', '-q', path.join(packs, 'pack')],
    { input: `${kept.join('\n')}\n` },
  );
  if (isPartialClone) {
    fs.writeFileSync(path.join(packs, `pack-${pack}.promisor`), '');
  }
  old
    .filter((name) => !name.includes(pack))
    .forEach((name) => fs.rmSync(path.join(packs, name), { force: true }));
  fs.readdirSync(objects)
    .filter((name) => /^[0-9a-f]{2}$/.test(name))
    .forEach((name) =>
      fs.rmSync(path.join(objects, name), { recursive: true }),
    );
}
