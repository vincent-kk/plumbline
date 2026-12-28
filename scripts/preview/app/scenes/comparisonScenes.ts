import type { Scene } from './scene';

const scene = (
  title: string,
  text: string,
  more: Partial<Scene> = {},
): Scene => ({
  title: `Comparison: ${title}`,
  world: { rows: [] },
  comparison: 'dimmed',
  expect: { anchor: 'compared', text },
  ...more,
});
/** A line that is faint until the cursor is in its place. */
const FAINT = 'faint: // They have hinges, which stand out from the wall';

/** The comparison of a file of a pull request, whose comments are judged. */
export const COMPARISON_SCENES: readonly Scene[] = [
  scene('comments are faint', FAINT),
  scene('each place says why once', 'comments only: // TODO: measure doors'),
  scene('a directive is as clear as code', '', {
    expect: { anchor: 'compared', text: ': // eslint-disable', isAbsent: true },
  }),
  scene('comments are clear where the cursor is', '', {
    thenClick: 'They have hinges',
    expect: { anchor: 'compared', text: FAINT, isAbsent: true },
  }),
  // VS Code puts the right cursor into the first change when it opens.
  scene('both sides of a change are clear where the cursor of one is', '', {
    expect: {
      ...{ anchor: 'compared', text: 'faint: /** Gives', isAbsent: true },
    },
  }),
  scene('without comments', 'src/lean.ts without comments (b2b2b2b', {
    comparison: 'without comments',
  }),
  scene('back from there', FAINT, { comparison: 'with comments again' }),
  scene('no comment is left without comments', '', {
    comparison: 'without comments',
    expect: { anchor: 'document', text: 'hinges', isAbsent: true },
  }),
];
