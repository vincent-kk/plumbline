/** The words of the graph's rows and columns. */
export const GRAPH_WORDS = {
  list: 'Commits',
  columns: {
    graph: 'Graph',
    description: 'Description',
    date: 'Date',
    author: 'Author',
    commit: 'Commit',
    pull: 'State',
  },
  graphWidth: 'Width of the graph',
  dateWidth: 'Width of the dates',
  authorWidth: 'Width of the authors',
  pullWidth: 'Width of the states',
  changes: {
    title: 'Uncommitted changes',
    /** Each after its number. */
    conflicted: 'in conflict',
    changed: 'changed',
    untracked: 'not tracked',
  },
  pull: 'Pull request',
} as const;
