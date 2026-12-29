// filid:contract AC-extension-message-settings
import * as fs from 'node:fs';
import { expect, it } from 'vitest';
import { PROVIDER } from '../constants/commitMessage';
import { USUAL_NAMES_ONLY } from '../constants/settings';
import { readMessageSettings } from '../lib/settings/readMessageSettings';

const read = (values: Record<string, unknown>) =>
  readMessageSettings({ get: (key) => values[`plumbline.${key}`] });
const manifest: {
  contributes: {
    configuration: {
      properties: Record<
        string,
        { default?: unknown; enum?: string[]; scope?: string }
      >;
    }[];
  };
} = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const contributed = Object.entries(
  Object.assign(
    {},
    ...manifest.contributes.configuration.map((one) => one.properties),
  ) as (typeof manifest.contributes.configuration)[number]['properties'],
).filter(([key]) => key.startsWith('plumbline.commitMessage.'));

it('sends to nobody by itself, and has the defaults of the manifest', () => {
  const usual = Object.fromEntries(
    contributed.map(([key, one]) => [key, one.default]),
  );
  expect(read(usual)).toEqual({
    ...{ provider: 'ask', instructions: '', language: 'auto', paths: {} },
    namesOnly: USUAL_NAMES_ONLY,
  });
  const [, provider] = contributed.find(([key]) => /provider$/.test(key)) ?? [];
  expect(provider?.enum).toEqual(Object.values(PROVIDER));
  expect(provider?.default).toBe(PROVIDER.ask);
});

it('takes what the user has set, and a mistake for the default', () => {
  const key = 'plumbline.commitMessage';
  expect(
    read({
      ...{ [`${key}.provider`]: 'codex', [`${key}.model`]: ' one ' },
      ...{ [`${key}.effort`]: 'low', [`${key}.codexPath`]: '/opt/codex' },
      [`${key}.namesOnly`]: ['a', 5],
    }),
  ).toMatchObject({
    ...{ provider: 'codex', model: 'one', effort: 'low', namesOnly: ['a'] },
    paths: { codex: '/opt/codex' },
  });
  const wrong = { [`${key}.provider`]: 'other', [`${key}.namesOnly`]: '.env' };
  expect(read(wrong)).toMatchObject({
    ...{ provider: 'ask', namesOnly: USUAL_NAMES_ONLY },
  });
});

it('lets no repository choose who gets the changes, or what is withheld', () => {
  const scopes = Object.fromEntries(
    contributed.map(([key, one]) => [key.split('.').at(-1), one.scope]),
  );
  expect(scopes).toEqual({
    ...{ provider: 'application', model: 'application', effort: 'application' },
    ...{ instructions: 'resource', language: 'resource' },
    ...{
      namesOnly: 'application',
      claudePath: 'machine',
      codexPath: 'machine',
    },
  });
});
