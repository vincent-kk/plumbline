import { vi } from 'vitest';
import { pageFixture } from '#vscode/features/graph/host/__tests__/helpers/pageFixture';
import { ROW_HEIGHT } from '#vscode/features/graph/view/constants/sizes';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createGraphPage } from '../../createGraphPage';
import { FAKE_BROWSER, FakeElement } from './fakePage';

/** The whole page over the real host and a real repository. The browser is made up; what is said goes both ways. */
export async function realPage(repository: TestRepository) {
  Object.entries(FAKE_BROWSER).forEach(([name, value]) =>
    vi.stubGlobal(name, value),
  );
  const { graph, host, said, say } = await pageFixture([repository]);
  /** The operations that the page asked to be run, in their order. */
  const ran: string[] = [];
  /** How many of them the host has told the end of. */
  let ended = 0;
  const root = new FakeElement();
  const page = createGraphPage({
    // It is as much of an element as the page needs here.
    page: root as unknown as HTMLElement,
    post: (message) => {
      if ('kind' in message && message.kind === 'run') {
        ran.push(String('operation' in message && message.operation));
      }
      graph.hear(message);
    },
  });
  const scroller = root.querySelector('.rows');
  if (scroller === null) {
    throw new Error('the page has no list');
  }
  scroller.clientHeight = 30 * ROW_HEIGHT;
  /** Lets both sides talk until neither has anything to say, and all that runs has ended. */
  const settle = async () => {
    do {
      for (const message of said.splice(0)) {
        ended += message.kind === 'run-ended' ? 1 : 0;
        page.take(message);
      }
      // It knows of the calls that read, and not of those that an operation makes.
      await host.quiet();
    } while (said.length > 0 || ended < ran.length);
  };
  await settle();
  const dialog = () => root.querySelector('dialog');
  const found = (what: string, among: readonly FakeElement[] = []) => {
    const one = among.find((element) => element.text().includes(what));
    if (one === undefined) {
      throw new Error(`nothing says ${what}`);
    }
    return one;
  };
  const optionOf = (label: string) => {
    const all = dialog()?.all() ?? [];
    const options = all.filter((one) => one.classList.contains('option'));
    const box = found(label, options).querySelector('input');
    if (box === null) {
      throw new Error(`${label} has no box`);
    }
    return box;
  };
  return {
    ...{ host, ran, say, settle, optionOf },
    /** What VS Code was made to say. */
    notes: () => host.vscode.notes.map(({ text }) => text),
    /** What the open question says, from its title on; nothing without one. */
    asked: () => dialog()?.text(),
    title: () => dialog()?.querySelector('h2')?.text(),
    /** The open question itself. */
    dialog,
    /** A button of the open question. */
    button: (label: string) =>
      found(
        label,
        dialog()
          ?.all()
          .filter((one) => one.classList.contains('act')),
      ),
    field: () => dialog()?.querySelector('.field')?.querySelector('input'),
    /** Scrolls the list. */
    scrollTo: async (top: number) => {
      scroller.scrollTo(top);
      await settle();
    },
    /** Opens the menu of the row that says this. */
    openMenu: async (words: string) => {
      const rows = scroller
        .all()
        .filter((one) => one.classList.contains('row'));
      scroller.pressRight(found(words, rows));
      await settle();
    },
    /** The buttons of the open menu; the same elements as long as it is open. */
    menu: () => root.querySelector('.menu')?.querySelectorAll('button') ?? [],
    /** Presses twice on the name of a reference. */
    switchTo: async (name: string) => {
      const labels = scroller
        .all()
        .filter((one) => one.classList.contains('ref'));
      scroller.pressTwice(found(name, labels));
      await settle();
    },
    /** Presses a button of the open question. */
    answer: async (label: string) => {
      const all = dialog()?.all() ?? [];
      const buttons = all.filter((one) => one.classList.contains('act'));
      found(label, buttons).press();
      await settle();
    },
    /** Takes another way in the open question. */
    choose: async (label: string) => {
      optionOf(label).change();
      await settle();
    },
    close: () => {
      graph.close();
      vi.unstubAllGlobals();
    },
  };
}
