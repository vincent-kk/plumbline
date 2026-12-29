import { vi } from 'vitest';
import * as vscode from 'vscode';
import { fire, window as host } from '#vscode/__tests__/helpers/fakeVscode';

type Uri = ReturnType<typeof vscode.Uri.file>;
/** A tab with a comparison. */
export interface ComparisonTab {
  readonly input: { readonly original: Uri; readonly modified: Uri };
  readonly label: string;
}

/**
 * Shows comparisons in one group of tabs, as VS Code does: each has a tab of its own, and one that is there comes to the front.
 * It gives what was run, too.
 */
export function comparisonTabs() {
  let tabs: ComparisonTab[] = [];
  const show = (
    next: readonly ComparisonTab[],
    activeTab: ComparisonTab | undefined,
  ) => {
    tabs = [...next];
    host.tabGroups.activeTabGroup = { activeTab, tabs };
    host.tabGroups.all = [host.tabGroups.activeTabGroup];
    fire('tabs', {});
  };
  vi.spyOn(vscode.window.tabGroups, 'close').mockImplementation(
    async (closed) => {
      const left = tabs.filter(
        (tab) => ![closed].flat().includes(tab as never),
      );
      show(left, left.at(-1));
      return true;
    },
  );
  /** Those that VS Code opens later, by what their titles begin with. */
  const held = new Map<string, { asked(): void; free: Promise<void> }>();
  const run = vi.spyOn(vscode.commands, 'executeCommand');
  run.mockImplementation(async (command, ...rest) => {
    if (command === 'vscode.diff') {
      const [left, right, label] = rest as [Uri, Uri, string];
      const [name, hold] =
        [...held].find(([begin]) => label.startsWith(begin)) ?? [];
      if (name !== undefined && hold !== undefined) {
        held.delete(name);
        hold.asked();
        await hold.free;
      }
      const there = tabs.find(
        ({ input }) =>
          String(input.original) === String(left) &&
          String(input.modified) === String(right),
      );
      const input = new vscode.TabInputTextDiff(left, right);
      const tab = there ?? { input, label };
      show(there ? tabs : [...tabs, tab], tab);
      const documents = [left, right].map((uri) => ({ uri }));
      Object.assign(vscode.workspace, { textDocuments: documents });
    }
  });
  return {
    ...{ run, show, tabs: () => tabs },
    /**
     * Has the next comparison with such a title wait. `asked` ends once VS Code was asked for it, and `letGo` lets its tab come.
     */
    hold: (begin: string) => {
      const [asked, free] = [
        Promise.withResolvers<void>(),
        Promise.withResolvers<void>(),
      ];
      held.set(begin, { asked: () => asked.resolve(), free: free.promise });
      return { asked: asked.promise, letGo: () => free.resolve() };
    },
    front: () => host.tabGroups.activeTabGroup.activeTab as ComparisonTab,
  };
}
