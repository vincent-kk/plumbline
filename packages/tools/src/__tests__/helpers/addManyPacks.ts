import * as fs from 'node:fs';
import * as path from 'node:path';
import type { TestRepository } from './testRepository';

/** More packs than git keeps before a fetch makes it pack them anew (`gc.autoPackLimit`). */
const PACKS = 52;

/**
 * Gives a repository so many packs, each with an object nothing refers to, that git would tidy
 * it after its next fetch, and asks for a commit-graph with every fetch.
 * @returns What tells whether git did either since.
 */
export function addManyPacks(repository: TestRepository) {
  const objects = path.join(repository.root, '.git/objects');
  const folder = path.join(objects, 'pack');
  for (let at = 0; at < PACKS; at++) {
    const input = `lost ${at}`;
    const id = repository.text(['hash-object', '-w', '--stdin'], { input });
    repository.run(['pack-objects', '-q', path.join(folder, 'pack')], {
      input: `${id}\n`,
    });
  }
  repository.run(['config', 'maintenance.autoDetach', 'false']);
  repository.run(['config', 'fetch.writeCommitGraph', 'true']);
  const before = fs.readdirSync(folder);
  const graphs = path.join(objects, 'info/commit-graphs');
  return () => {
    const after = fs.readdirSync(folder);
    return {
      lost: before.filter((name) => !after.includes(name)).length,
      isFetched: after.length > before.length,
      hasGraph: fs.existsSync(graphs),
    };
  };
}
