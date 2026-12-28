// filid:contract AC-graph-view-facts
import { describe, expect, it } from 'vitest';
import type { HostMessage } from '@apps/graph/host';
import { LIMITS } from '@apps/graph/host/constants/limits';
import { createRepositoryFacts } from '../lib/model/createRepositoryFacts';
import { refsAt } from './helpers/heardGraph';

const OPENED: Extract<HostMessage, { kind: 'opened' }> = {
  ...{ kind: 'opened', token: 't', repositories: ['a'], place: 0 },
  filters: {
    ...{ hidesInactive: false, hidesLocal: false, hidesRemote: false },
    inactiveDays: 90,
  },
  form: {
    ...{ hidesTags: false, hidesStashes: false, onlyBranches: [] },
    ...{ hiddenRemotes: [], order: 'date', firstParentOnly: false },
  },
  ...{ limits: LIMITS, looksUpPulls: false },
  filesView: { isList: false, isCompact: true },
  columns: { date: true, author: true, commit: true, pull: true },
};

describe('what is known of the repository', () => {
  it('is nothing before one is opened, whatever is told', () => {
    const facts = createRepositoryFacts();
    facts.take({ kind: 'repositories', repositories: ['a'], place: 0 });
    facts.keepColumns(OPENED.columns);
    expect([facts.opened, facts.refs]).toEqual([undefined, undefined]);
  });

  it('is what was told last, and stays the answer to its opening', () => {
    const facts = createRepositoryFacts();
    facts.take(OPENED);
    facts.take({ kind: 'repositories', repositories: ['a', 'b'], place: 1 });
    const form = { ...OPENED.form, onlyBranches: ['refs/heads/side'] };
    facts.take({ kind: 'form', request: 1, filters: OPENED.filters, form });
    const filesView = { isList: true, isCompact: true };
    facts.take({ kind: 'files-view', filesView });
    const columns = { ...OPENED.columns };
    facts.keepColumns(columns);
    expect(facts.opened).toEqual({
      ...OPENED,
      ...{ repositories: ['a', 'b'], place: 1, form, filesView },
    });
    expect(facts.opened?.columns).toBe(columns);
  });

  it('may lack a repository until the next list has all', () => {
    const facts = createRepositoryFacts();
    facts.take({ ...OPENED, unfound: 'killed' });
    facts.take({ ...OPENED, kind: 'form', request: 1 });
    expect(facts.opened?.unfound).toBe('killed');
    const list = {
      kind: 'repositories',
      repositories: ['a'],
      place: 0,
    } as const;
    facts.take(list);
    expect(facts.opened?.unfound).toBeUndefined();
    facts.take({ ...list, unfound: 'git-missing' });
    expect(facts.opened?.unfound).toBe('git-missing');
  });

  it('loses the references and the branches with another one', () => {
    const facts = createRepositoryFacts();
    facts.take(OPENED);
    const refs = { kind: 'refs', refs: refsAt(1) } as const;
    facts.take({ ...refs, missing: [], remotes: [] });
    const side = {
      ref: 'refs/heads/side',
      name: 'side',
      commit: 'a'.repeat(40),
    };
    const branches = { kind: 'branches', branches: [side] } as const;
    facts.take(branches);
    expect(facts.refs).toMatchObject(refs);
    expect(facts.branches).toBe(branches);
    facts.take(OPENED);
    expect([facts.refs, facts.branches]).toEqual([undefined, undefined]);
  });
});

describe('what the user has chosen', () => {
  const [A, B] = ['refs/heads/a', 'refs/heads/b'];
  /** The facts after some presses, each with the number of its request, and how the host tells of them. */
  const setup = (...presses: readonly (readonly string[])[]) => {
    const facts = createRepositoryFacts();
    facts.take(OPENED);
    const formOf = (onlyBranches: readonly string[]) => ({
      ...{ ...OPENED.form, onlyBranches },
    });
    presses.forEach((refs, at) => facts.choose({ form: formOf(refs) }, at + 1));
    return {
      facts,
      tell: (request: number, refs: readonly string[]) => {
        const { filters } = OPENED;
        facts.take({ kind: 'form', request, filters, form: formOf(refs) });
      },
      chosen: () => facts.opened?.form.onlyBranches,
    };
  };

  it('is shown at once, and not undone by the answers to older presses, also when one of them is alike', () => {
    const presses = [[A], [], [A]];
    const { chosen, tell } = setup(...presses);
    expect(chosen()).toEqual([A]);
    const seen = presses.map((refs, at) => {
      tell(at + 1, refs);
      return chosen();
    });
    expect(seen).toEqual([[A], [A], [A]]);
    // From now on it is what the host says, as when all filters were taken back.
    tell(4, []);
    expect(chosen()).toEqual([]);
  });

  it('follows the host again although the answer to an older press never came', () => {
    const { chosen, tell } = setup([A], [A, B]);
    tell(2, [A, B]);
    tell(3, [B]);
    expect(chosen()).toEqual([B]);
  });

  it('is what the host answers to the last press, also when that is something else', () => {
    const { chosen, tell } = setup([A], [A, B]);
    tell(2, [B]);
    expect(chosen()).toEqual([B]);
  });

  it('is what the host has again when that refused the last press, and no older one', () => {
    const { chosen, facts, tell } = setup([A], [A, B]);
    expect(facts.drop(1)).toBe(false);
    expect(chosen()).toEqual([A, B]);
    tell(1, [A]);
    expect(facts.drop(2)).toBe(true);
    expect(chosen()).toEqual([A]);
    // Another request that is refused has nothing to do with it.
    expect(facts.drop(3)).toBe(false);
    tell(3, []);
    expect(chosen()).toEqual([]);
  });

  it('keeps a filter and a form that were chosen one after the other', () => {
    const { chosen, facts, tell } = setup([A]);
    const filters = { ...OPENED.filters, hidesLocal: true };
    facts.choose({ filters }, 2);
    tell(1, [A]);
    expect([facts.opened?.filters, chosen()]).toEqual([filters, [A]]);
  });

  it('is over with another repository, whose first form counts', () => {
    const { chosen, facts, tell } = setup([A], [A, B]);
    facts.take(OPENED);
    expect(chosen()).toEqual([]);
    expect(facts.drop(2)).toBe(false);
    tell(1, [B]);
    expect(chosen()).toEqual([B]);
  });
});
