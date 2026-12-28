# preview — Contract

## Requirements

- `preview:setup` is the only command that downloads. It says what and where first, skips
  what is there, starts nothing that stays, and leaves no half of a download behind.
- VS Code for the Web has a folder of its own, because `test-web` empties the folder before
  it downloads. With anything else in it, `preview:setup` stops instead.
- `preview:clean` keeps a browser that another project uses. Playwright's own `uninstall`
  also deletes what it finds unused by others, so it is not called.

## API Contracts

- The bundle differs from the product's code in four ways, all made by `lib/build/`:
  - Node modules are empty. The build fails when code of one is reached, since it would do
    nothing without an error.
  - `Buffer` comes from a package.
  - Files have the scheme of the preview's folder instead of `file`. The generated manifest
    changes the same word in the conditions of the commands.
  - `blobId` of `tools/git` always answers that it knows no id, as the product's own does for an unknown length,
    since a browser has none of Node's hashes. The build fails when a file that has to be replaced was not, as after it was moved.
- The pages of the graph and of the reviewer have scripts of their own, bundled by `lib/build/buildPages.mjs` and
  checked with the types of a browser (`app/graph/page/tsconfig.json`), which the rest of the
  preview must not see: a name of the browser would then compile in code that runs elsewhere. The page is the
  product's own; only the host that answers it is made up, over a repository in the types of `graph/data`.
  `__tests__/graphHosts.test.ts` says each kind of message to it and to the product's host over a real repository, and
  fails when one tells another kind than the other: a made-up host that answers more than the product hides a button
  that does nothing in the product. It differs on purpose only in what no kind shows: it answers at once, so that
  `state` is never `reading` and a search is not told twice, and the files of a commit are made up. A text of
  somebody else enters the page only as a text node or an attribute, but
  for what `Commit Details` draws of a commit, which comes through the product's own gates. The facts and
  answers of every operation are tables, so that one that is added does not compile here without them.
- The graph is also judged by a real repository, since an invented one is as tidy as its author
  made it. `scripts/measure/graph/collectGraph.ts` reads one into `out/real-graph/`, which git ignores because
  it holds the names of real people. Without that file the build leaves its scenes out, so no check needs it.
  The time between frames that such a scene prints counts only when it runs alone: the windows of other
  scenes slow it down.
- The reviewer is the product's own, so that a press does what it does in the product; only what git and GitHub answer
  is made up, in `app/review/`. `__tests__/reviewAnswers.test.ts` holds these answers to those that the product reads
  from a real repository with the same texts and from the answers of the fake GitHub of the window tests. Nothing holds the
  list of requested reviews, the next page of a list or a failure to GitHub's, which that fake has not. The answers
  take a moment once the scene is shown, so that a person sees what is told meanwhile.
- Each scene makes the page of the reviewer anew, without what the last one left in it. What waits to be sent is kept until
  the scene ends, in place of the files of the product. What becomes of a review that is sent is made up as well, and
  nothing leaves the browser.
- A press that the preview does not follow says so in a message. One that does nothing looks like a defect of the product,
  and nobody could tell it from one.
- The comparison of a pull request is drawn by the product's own code over a sample whose judgement is written by hand,
  since the compiler that judges runs in a thread, which the browser has not. What it judges is checked elsewhere.
- The list a person chooses from is short and has names of its own, in `app/scenes/toLookAt.ts`. A scene comes
  into it only when it shows something else than the others before anything is pressed. A title there that no
  scene has stops the preview at its start.
- A scene's expected text is a literal, never taken from the product's constants. Otherwise
  a wrong text would expect itself. A color of ours is written down for each kind of theme, so that no scene
  fails in another theme for a reason that everybody has learnt to pass over.
- `lib/check/readAnchor.mjs` finds elements by the class names of the pinned version of VS
  Code. A new version may need new ones.
- The colors of git in `app/gitColors.json` are there because the browser has no git extension, which
  offers them in the product.
- Every text of an open hover and of a drawn view has a contrast of 4.5 to 1 and every icon one of 3 to 1, in the
  theme that is checked. The lines between groups are left out, because they tell nothing.
- No code lens in sight stays empty. VS Code makes the room of one a frame or two before its text, so a picture waits for that;
  a room that stays empty is a line with nothing in it to a user, and the scene fails. A scene that ends before there is any lens
  says nothing of this; those that expect the text of one do.
- Each scene has lenses of its own, but VS Code keeps a drawn view with the provider that drew it first.
  The side bar therefore hides between two scenes, through a context key of the manifest.
- The page of `Commit Details` obeys the rules for links and images below as the hover does. Its elements
  may have no style or handler of their own, and its icon font must be loaded.
- Every scene of the graph fails when a button or the field of its bar lies over another one, or when what is said of a
  search is cut, since only a browser lays them out.
- A scene that asks for a tidy hover fails when the hover scrolls or when the middle of an icon
  is more than half a pixel from the middle of its line. The width of a text is an estimate in
  the product, so only this check shows that the lines fit.
- Every scene of our pages fails when the middle of what an icon draws is more than three quarters of a pixel from the middle of the capitals
  beside it. The box of the icon is not asked, for the font draws some icons at the top of theirs. Words that something around them cuts off do not count, as the
  other lines of a message that is folded.
- Whatever a scene of the hover expects, its links may lead only to the product's commands, its made-up
  repository and addresses the reader sees, and its images must be embedded. A comparison of
  Markdown texts cannot show this: what they become is decided by VS Code.
- The check moves the pointer to a corner before it chooses a scene, and chooses it without the
  pointer. A hover that opens under the pointer closes when the pointer leaves, and the scene then
  fails without a defect, more often on a busy machine. A scene that expects a hover fails when none is
  open at the end, so that no check of a hover passes for want of one.
- A served page looks for the id of the newest build and offers a reload, because an old bundle
  over new files looks like a defect. The files of `preview` and of `preview:check` are apart,
  so that a check never replaces what an open page shows.
- The settings of a scene are set for the browser's user, and the next scene gives back what
  they replaced, so a theme chosen by hand stays. What was replaced is kept over a reload of the page, or a
  setting of a scene would stay in that browser for good. A scene that needs a theme sets both
  preferred themes, because the page follows the browser's choice of dark or light.
- The clock of the scenes stands still at noon in UTC, so a date reads the same in most time
  zones.

## Acceptance Criteria

No group is declared: `preview:check` shows every scene and compares its text, and the tests
beside this file cover the downloads with functions that download nothing.

## Last Updated

With every change to what is downloaded, to a difference of the bundle, or to how a scene is
checked.
