// filid:contract AC-graph-view-host
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pageFixture } from '#vscode/features/graph/host/__tests__/helpers/pageFixture';
import type { GraphFilters } from '#vscode/features/graph/host';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createRepositoryFacts } from '../lib/model/createRepositoryFacts';
import { viewMenu } from '../lib/operations/menus/viewMenu';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** The page only knows of its own choices what the host answers, so both are looked at together. */
describe('a choice on the page', () => {
  let repository: TestRepository;
  let host: Awaited<ReturnType<typeof pageFixture>>;
  let facts: ReturnType<typeof createRepositoryFacts>;
  beforeEach(async () => {
    repository = TestRepository.create();
    repository.write('a', '1');
    repository.commit('One');
    repository.run(['branch', 'side']);
    host = await pageFixture([repository]);
    facts = createRepositoryFacts();
    hear();
  });
  afterEach(() => {
    host.graph.close();
    repository.dispose();
  });
  /** Takes what the host has told since the last time. */
  const hear = () => {
    for (const message of host.said.splice(0)) {
      if (
        message.kind === 'opened' ||
        message.kind === 'form' ||
        message.kind === 'refs'
      ) {
        facts.take(message);
      }
    }
  };
  const opened = () => {
    if (facts.opened === undefined) {
      throw new Error('no repository was opened');
    }
    return facts.opened;
  };
  const say = async (kind: string, more: object) => {
    await host.say(kind, more);
    hear();
  };

  it('is shown, and taken back by another press: what is hidden', async () => {
    const toggle = (
      field: keyof Omit<GraphFilters, 'inactiveDays'>,
    ): Promise<void> => {
      const { filters } = opened();
      return say('filter', {
        filters: { ...filters, [field]: !filters[field] },
      });
    };
    const branches = () => facts.refs?.refs.branches.length;
    const { filters: first } = opened();
    expect(branches()).toBe(2);
    await toggle('hidesLocal');
    expect([opened().filters.hidesLocal, branches()]).toEqual([true, 1]);
    // The one before stays when another one is chosen.
    await toggle('hidesRemote');
    expect(opened().filters).toEqual({
      ...{ ...first, hidesLocal: true, hidesRemote: true },
    });
    await toggle('hidesRemote');
    await toggle('hidesLocal');
    expect([opened().filters, branches()]).toEqual([first, 2]);
  });

  it('is shown, and taken back by another press: every entry of the view that is told to the host', async () => {
    const asked: object[] = [];
    const entries = () =>
      viewMenu(opened().columns, opened().form, false, {
        onForm: (change) =>
          asked.push({ form: { ...opened().form, ...change } }),
        // The page keeps its columns itself.
        onColumns: () => undefined,
      }).filter((one) => typeof one === 'object');
    const press = async (label: string) => {
      entries()
        .find((one) => one.label === label)
        ?.onPress?.();
      for (const one of asked.splice(0)) {
        await say('form', one);
      }
    };
    const isOn = (label: string) =>
      entries().find((one) => one.label === label)?.isOn;
    const { form: first } = opened();
    const all = entries().map(({ label }) => label);
    const [orders, parts] = [all.slice(3, 6), all.slice(6)];
    expect([orders.length, parts.length]).toEqual([3, 3]);
    const order = orders.find(isOn) ?? '';
    for (const label of [...orders.toReversed(), ...parts]) {
      await press(label);
      expect(isOn(label), label).toBe(true);
    }
    expect(parts.map(isOn)).toEqual([true, true, true]);
    for (const label of parts) {
      await press(label);
      expect(isOn(label), label).toBe(false);
    }
    await press(order);
    expect(opened().form).toEqual(first);
  });
});
