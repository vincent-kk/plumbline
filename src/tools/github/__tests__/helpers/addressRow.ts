import { expect } from 'vitest';
import { identifyRemote } from '../../lib/remote/identifyRemote';
import { parseRemoteAddress } from '../../lib/remote/parseRemoteAddress';

/** One expected row: form, host, port, prefix, owner, repository, support, had credentials. */
export type AddressRow = readonly [
  form: string,
  host: string | null,
  port: number | null,
  pathPrefix: string,
  owner: string | null,
  repo: string | null,
  support: string,
  hadCredentials: boolean,
];

/** The invented secrets of the rows, in whole or as a careless split would leave them. */
const SECRETS = /SECRET|secret|TOKEN123|pa55|tok\b|:p\b|en@|x-access/;

/** Checks one address against its row, with no host registered, and for leaked secrets. */
export function expectRow(input: string, row: AddressRow): void {
  const address = parseRemoteAddress(input);
  const target = identifyRemote(address, {
    enterpriseHosts: [],
    sshHostAliases: {},
  });
  expect([
    address.form,
    address.host ?? null,
    address.port ?? null,
    address.pathPrefix,
    address.owner ?? null,
    address.repo ?? null,
    target.support,
    address.hadCredentials,
  ]).toEqual(row);
  expect(JSON.stringify([address, target])).not.toMatch(SECRETS);
}
