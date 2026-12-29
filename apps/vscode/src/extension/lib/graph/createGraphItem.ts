import * as vscode from 'vscode';
import { COMMANDS } from '../../constants/commands';
import { GRAPH_BUTTON, SCREENS } from '../../constants/screens';

/** What the button of the graph stands on. */
interface GraphItemNeeds {
  /** Tells whether a folder of the window is in a repository, without a start of git. */
  readonly hasRepository: () => Promise<boolean>;
  /** Tells of each repository that a file was opened of. */
  readonly onKnown: (hear: () => void) => vscode.Disposable;
}

const { icon } = SCREENS.graph;

/**
 * Creates the button of the status bar that opens the graph: the last one of those on the left, where what others show
 * there comes before it and it has the same place for every file. It is there once the window has a repository.
 */
export function createGraphItem({
  hasRepository,
  onKnown,
}: GraphItemNeeds): vscode.Disposable {
  const item = vscode.window.createStatusBarItem(
    'plumbline.graph',
    vscode.StatusBarAlignment.Left,
    Number.MIN_SAFE_INTEGER,
  );
  Object.assign(item, {
    ...{ command: COMMANDS.openGraph, name: GRAPH_BUTTON.name },
    ...{
      text: `$(${icon}) ${GRAPH_BUTTON.text}`,
      tooltip: GRAPH_BUTTON.tooltip,
    },
  });
  let isKnown = false;
  /** Counts the looks; one that another overtook shows nothing. */
  let turn = 0;
  const look = async () => {
    const mine = (turn += 1);
    const isThere = await hasRepository();
    if (mine !== turn) {
      return;
    }
    if (isThere || isKnown) {
      item.show();
    } else {
      item.hide();
    }
  };
  void look();
  return vscode.Disposable.from(
    item,
    vscode.workspace.onDidChangeWorkspaceFolders(() => void look()),
    onKnown(() => {
      isKnown = true;
      item.show();
    }),
  );
}
