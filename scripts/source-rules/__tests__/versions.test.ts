// filid:contract AC-scripts-versions
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers/productFiles';

const read = (file: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const manifestOf = (folder: string) => read(`${folder}/package.json`);
/** What leaves the repository. */
const PRODUCTS = ['apps/vscode', 'apps/cli'];
/** What goes into the products. */
const PARTS = ['packages/tools', 'packages/features'];

describe('the versions of the packages', () => {
  it('are one for all products, and stay so with every change', () => {
    const products = PRODUCTS.map(manifestOf);
    expect(new Set(products.map(({ version }) => version)).size).toBe(1);
    expect(read('.changeset/config.json').fixed).toEqual([
      products.map(({ name }) => name),
    ]);
    // pnpm packs no product while a part has none, and this one says that it never leaves the repository.
    expect(PARTS.map((one) => manifestOf(one).version)).toEqual(
      PARTS.map(() => '0.0.0'),
    );
  });

  it('name the parts for the build alone, since npm could not install them', () => {
    for (const { dependencies = {}, devDependencies } of PRODUCTS.map(
      manifestOf,
    )) {
      expect(devDependencies['@plumbline/tools']).toBe('workspace:*');
      expect(Object.keys(dependencies).join()).not.toContain('@plumbline/');
    }
    expect(
      manifestOf('apps/vscode').devDependencies['@plumbline/features'],
    ).toBe('workspace:*');
  });
});
