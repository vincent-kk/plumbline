import * as fs from 'node:fs';
import * as path from 'node:path';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';

/** Writes a program of the shell beside a repository and gives its path. */
export function program(
  repository: TestRepository,
  name: string,
  script: string,
): string {
  const file = repository.sibling(name);
  fs.writeFileSync(file, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return file;
}

/** Makes a program the hook of that name. */
export function hook(
  repository: TestRepository,
  name: string,
  script: string,
): void {
  const file = path.join(repository.root, '.git/hooks', name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
}
