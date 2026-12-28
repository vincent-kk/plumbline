// filid:contract AC-graph-actions-issue
import { describe, expect, it } from 'vitest';
import { createIssuer } from '../lib/issue/createIssuer';
import type { Issued } from '../types/issued';

interface Ticket extends Issued {
  readonly of: { readonly names: readonly string[] };
}
const of = { names: ['main'] };

describe('what is given out', () => {
  it('is taken back once', () => {
    const issuer = createIssuer();
    const ticket = issuer.issue<Ticket>({ of });
    expect(ticket.of.names).toEqual(['main']);
    issuer.redeem(ticket);
    expect(() => issuer.redeem(ticket)).toThrow(TypeError);
  });

  it('is not what somebody else made, a copy, or of another issuer', () => {
    const issuer = createIssuer();
    const ticket = issuer.issue<Ticket>({ of });
    // @ts-expect-error -- the compiler refuses an object made by hand
    expect(() => issuer.redeem({ of })).toThrow(TypeError);
    expect(() => issuer.redeem({ ...ticket })).toThrow(TypeError);
    expect(() => createIssuer().redeem(ticket)).toThrow(TypeError);
    issuer.redeem(ticket);
  });

  it('cannot be changed, down to what it holds', () => {
    const { of: held } = createIssuer().issue<Ticket>({
      of: { names: ['main'] },
    });
    expect(() => Object.assign(held.names, ['other'])).toThrow(TypeError);
    expect(() => Object.assign(held, { names: [] })).toThrow(TypeError);
    const names = ['main'];
    createIssuer().issue<Ticket>({ of: Object.freeze({ names }) });
    expect(() => names.push('other')).toThrow(TypeError);
  });
});
