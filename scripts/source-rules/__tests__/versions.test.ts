// filid:contract AC-scripts-versions
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers/productFiles';

const read = (file: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const manifestOf = (folder: string) => read(`${folder}/package.json`);
/** What leaves the repository; core goes with each of them. */
const PRODUCTS = ['apps/vscode', 'apps/cli'];

describe('the versions of the packages', () => {
  it('are one for all products, and stay so with every change', () => {
    const products = PRODUCTS.map(manifestOf);
    expect(new Set(products.map(({ version }) => version)).size).toBe(1);
    expect(read('.changeset/config.json').fixed).toEqual([
      products.map(({ name }) => name),
    ]);
    // pnpm packs no product while core has none, and this one says that it never leaves the repository.
    expect(manifestOf('packages/core').version).toBe('0.0.0');
  });

  it('name core for the build alone, since npm could not install it', () => {
    for (const { dependencies = {}, devDependencies } of PRODUCTS.map(
      manifestOf,
    )) {
      expect(devDependencies['@plumbline/core']).toBe('workspace:*');
      expect(Object.keys(dependencies)).not.toContain('@plumbline/core');
    }
  });
});
