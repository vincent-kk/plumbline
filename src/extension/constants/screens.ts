import { COMMANDS } from './commands';

/** The features that the list of the status bar offers, in this order. */
export const SCREENS = {
  graph: {
    /** Not that of a branch: VS Code shows it for the current branch, close to the button, and it is the tallest of all. */
    icon: 'git-commit',
    label: 'Branch Graph',
    detail: 'Branches, commits and what can be done with them',
    /** Opens its tab. */
    command: COMMANDS.openGraph,
  },
  review: {
    icon: 'git-pull-request',
    label: 'Pull Request Review',
    detail: 'Read a pull request file by file',
    /** VS Code's own command that shows a view. */
    command: 'plumbline.reviewer.focus',
  },
  commitDetails: {
    icon: 'inspect',
    label: 'Commit Details',
    detail: 'The commit of the line, its files and the history',
    command: 'plumbline.commitDetails.focus',
  },
  messages: {
    icon: 'sparkle',
    label: 'Commit Messages',
    detail: 'Choose who writes them for you, and which model',
    /** They have no place of their own: the button is in Source Control, and this tells that it is there. */
    command: COMMANDS.chooseMessageModel,
  },
} as const;

/** The button in the status bar that opens the graph with one press. */
export const GRAPH_BUTTON = {
  name: 'Plumbline Graph',
  text: 'Graph',
  tooltip: 'Open the Branch Graph',
} as const;
