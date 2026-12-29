// filid:contract AC-extension-trust
import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, it } from 'vitest';

it('the manifest keeps the extension off in an untrusted workspace, with the reason', () => {
  const { capabilities } = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8'),
  );
  expect(capabilities.untrustedWorkspaces).toEqual({
    supported: false,
    description: expect.stringMatching(/^[A-Z].*\.$/),
  });
});
