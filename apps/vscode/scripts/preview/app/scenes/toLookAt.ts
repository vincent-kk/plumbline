/** A scene that is worth opening by hand, under a name that says what can be tried in it. */
export interface ToLookAt {
  readonly label: string;
  readonly detail: string;
  /** The title of the scene. */
  readonly title: string;
  /** Only a machine with a collected repository has this scene. */
  readonly isOptional?: true;
}

/**
 * What a person looks at, by what it belongs to. Most scenes are for the checks alone: many differ only
 * after the check pressed something, so that they look the same when they are opened by hand.
 */
export const TO_LOOK_AT: Readonly<Record<string, readonly ToLookAt[]>> = {
  'Pull request': [
    {
      label: '1. Choosing a pull request',
      detail:
        'Press one for its preview. Press it twice, or press Start Review, to go on',
      title: 'Review: a pull request is chosen',
    },
    {
      label: '2. Reviewing it',
      detail:
        'Press a file, tick its box, hide tests and docs, pick a commit. Nothing can be sent yet',
      title: 'Review: a pull request is reviewed',
    },
    {
      label: 'Files in deep folders',
      detail:
        'Fold a folder, or press View as List beside the arrows for a list',
      title: 'Review: a tree of deep folders',
    },
    {
      label: 'A large one',
      detail: '214 files and a long description',
      title: 'Review: 214 files and a long description',
    },
    {
      label: 'A comparison with comments that changed',
      detail:
        'Put the cursor into a faint place, and press <!> at the top right. </> in its place goes back',
      title: 'Comparison: comments are faint',
    },
  ],
  'Branch graph': [
    {
      label: 'A usual repository',
      detail:
        'Press a commit, drag one onto another, pick several with Shift, open the menus',
      title: 'Graph: a usual repository',
    },
    {
      label: 'A real repository',
      detail: 'Nearly 100,000 commits, to scroll and to search',
      title: 'Graph: a real repository',
      isOptional: true,
    },
    {
      label: 'Many branches',
      detail: 'Lanes side by side and long names',
      title: 'Graph: many branches',
    },
    {
      label: 'A merge that stopped at conflicts',
      detail: 'What is told, and Abort and Continue',
      title: 'Graph: a merge stopped at conflicts',
    },
  ],
  Lenses: [
    {
      label: 'Line end and hover',
      detail: 'Point at the grey text behind the line',
      title: 'Hover: everything at once',
    },
    {
      label: 'Above a function',
      detail: 'The author, the time and the pull request',
      title: 'Code lens: with a pull request',
    },
    {
      label: 'Whole-file blame: the heatmap alone',
      detail:
        'What Toggle Blame Heatmap turns on first. Point behind a line for its commit',
      title: 'File blame: bands of age',
    },
    {
      label: 'Whole-file blame: the heatmap and the commits beside the code',
      detail: 'The other form, by the setting plumbline.fileBlame.style',
      title: 'File blame: the commits beside the code',
    },
    {
      label: 'Open Commit',
      detail: 'The changed files side by side',
      title: 'Open Commit: every kind of change',
    },
  ],
  'Side bar': [
    {
      label: 'Commit Details and Changed Files',
      detail: 'Move the cursor, and it follows',
      title: 'Commit Details: a merged pull request',
    },
    {
      label: 'File History and Line History',
      detail: 'Press a row',
      title: 'Histories: merged pull requests',
    },
    {
      label: 'File History in a partial clone',
      detail: 'Press the last row, which fetches the rest',
      title: 'Histories: a fetch may tell more',
    },
    {
      label: 'Not signed in to GitHub',
      detail: 'What stands in the place of the pull request',
      title: 'Commit Details: a sign-in is needed',
    },
  ],
};
