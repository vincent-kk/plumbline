// Measurement of what the extension does when a file is opened, when references change while files are open, and in very long
// files. It prints numbers only: no path, title or name.
// Usage: pnpm run vscode measure:opening-files --source <repository> [--files 12] [--rounds 5]
// To compare two versions, run it by turns in two checkouts. The source is only read: the measured repository is a
// `clone --shared` of it in a temporary folder with some of its files checked out, which is deleted at the end.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { copyRepository } from './copyRepository';
import { measureArriving } from './parts/measureArriving';
import { measureLenses } from './parts/measureLenses';
import { measureLineEnds } from './parts/measureLineEnds';
import { measureMoved } from './parts/measureMoved';
import { measureNames } from './parts/measureNames';
import { measureWritten } from './parts/measureWritten';

const option = (name: string, fallback?: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return value;
};

async function main(): Promise<void> {
  const rounds = Number(option('rounds', '5'));
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-opening-'));
  try {
    const copy = copyRepository(
      path.resolve(option('source')),
      path.join(folder, 'copy'),
      Number(option('files', '12')),
    );
    console.log(`LOAD ${os.loadavg()[0]?.toFixed(0)}`);
    await measureNames(copy, rounds);
    await measureLineEnds(copy, rounds);
    await measureMoved(copy, rounds, 0);
    await measureMoved(copy, rounds, Math.floor(copy.files.length / 2));
    await measureWritten(copy);
    measureLenses();
    measureArriving();
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
