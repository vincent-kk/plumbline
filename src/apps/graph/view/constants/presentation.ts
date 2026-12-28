/** The words of the graph's rows and columns. */
export const GRAPH_WORDS = {
  list: 'Commits',
  columns: {
    graph: 'Graph',
    description: 'Description',
    date: 'Date',
    author: 'Author',
    commit: 'Commit',
  },
  graphWidth: 'Width of the graph',
  dateWidth: 'Width of the dates',
  authorWidth: 'Width of the authors',
  changes: {
    title: 'Uncommitted changes',
    /** Each after its number. */
    conflicted: 'in conflict',
    changed: 'changed',
    untracked: 'not tracked',
  },
} as const;
