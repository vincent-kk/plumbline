# pull-request/view — Contract

## Requirements

The page is told everything by `ToPage` and says everything by `ToHost`, both of `pull-request/host`. It has two steps and no
way to be between them: to choose a pull request, with one of them beside the list, and to review it.

## API Contracts

- The build makes `dist/webview/review.js` of `lib/page/main.ts`. The shell has an element `#review`; without it the
  script does nothing. The look is a piece of a style sheet, `REVIEW_STYLE`, which the wiring gives to that shell.
- The page says `ready` each time VS Code makes it, and is told everything then. So it asks for nothing that it had before.
- Messages have no answer of their own. What the page is told last of a kind takes the place of what came before, so that a
  message that is lost or late is made good by the next one. A list ends what was told of the files before it: another
  pull request may come next, whose files are told only once they are known.
- The page is drawn anew after each message and each press. The focus and what was scrolled stay where they were, a long line of code in the description among it. A file
  that is ticked while viewed ones are hidden goes, and the next one has the focus: a reader goes on by keys.
- Tab goes to each list once, to the row that had the focus last, else to the one that is picked, else to the first. The
  arrows, Home and End move in that list alone. So a list of thousands of rows is one step on the way to the next part.
- Of the commits and the files only the rows near those in sight are on the page, since a pull request can have thousands of
  them and each drawing would else take longer than a press may. The row that Tab reaches and the picked one are always there, or a
  scroll would take the focus and the way back to the picked row. All rows have one height, by which the place of
  each is known without the others. A row says its place and how many stand beside it, among the commits or in its
  folder, since a screen reader cannot count what is not there.
- The pull requests to choose from are all on the page: they come by the page, and their rows are not of one height.
- With 6,106 files in 1,334 folders and 1,554 commits, what a press or a message changes is seen within 50 ms, and no frame of
  a scroll takes longer than 33 ms. `pnpm run vscode measure:review-page` measures it.
- A message that is being written is not disturbed: its cursor, its selection and the height of its field stay, and while a
  letter is put together from several keys, as in Korean, nothing is drawn until that letter is done.
- What the host tells while the user holds a button down is known at once, and is drawn once the button is let go of (`createPressHold`). What the
  press itself changes is drawn at once. Such a press counts for what the user saw: a mark for the commit whose files were in sight, and a
  commit that has gone meanwhile is not picked. The end of a letter does not draw during a press either.
- What the host tells while the user scrolls is known at once too, and is drawn once the scroll has ended, momentum included, or once the scroll bar is let go of
  (`createScrollHold`). A drawing replaces what scrolls, which ends the gesture, and the files of a large pull request come in
  many answers. The rows that come into sight are drawn meanwhile, as they were told before. What the user presses is drawn at once.
  A press on such a row is about what it shows, though the page knows more by then: a mark is said for the commit whose files
  were in sight, and a file is opened of the commit in whose list it stood.
- In the narrowest side bar words are cut or go to the next line, and no two parts lie over each other.
- `data-drawn-ms` of the page says how long the last drawing took, for the checks of the preview.

- A pull request is known by the id that GitHub gave it. Two repositories have the same numbers, and what waits in one
  must not be shown in the other.
- The host knows which commit is picked, and says so with the pull request. The page takes it when it begins with that pull
  request, as after the list and when VS Code has made it anew, since only the files of that commit are told then. Later
  its own press counts, which a message that was on its way must not undo.
- The files stay until others are told, also when the commits change: these can be known after the files, and the host says
  only what is new. The files of a commit that is gone go with it.

### Choosing

- One press shows what a pull request is about, beside the list. Two presses, or the button, begin the review, as a
  second press opens a thing in every list of VS Code. The page counts them itself: the row of the first press is drawn anew
  before the second one comes, so the browser tells of no double click. It goes by when the user pressed and not by when it heard of it:
  what the first press draws can take longer than two presses lie apart.
- The one that was pressed last is shown, whatever comes about others until then. With another list there is none.
- What the reviewers and the checks say comes after the list. Its place is kept, so that no row moves when it comes; that
  it could not be read is told by the pointer alone, since the list is of use without it.

### Reviewing

- The title and the foot stay in their places. The description, the commits and the files scroll each in its own, so that
  a long text pushes no file away. The user can set the first two heights, and they are kept.
- The way to the page of the pull request has the icon of every press that opens a page of GitHub (`src/extension/DETAIL.md`).
- The icon that switches to the branch stands beside the way to GitHub in every state. While a press would do nothing it is
  faint and says why: git is at it, or the user is on that branch. One that goes away makes the user look for it, and moves the
  one beside it. It can have the focus all the same, and says to a screen reader that it cannot be pressed.
  - What comes of the press is told by a line right below that row, above the title. Farther down it was not read as the result.
  - The line says where git goes, with a small icon that stops the wait for the remote, then where the user is, with the way back, and
    what a press did not do. It stands in one place for all of that, so that the eye sees the end where it saw the beginning. Elsewhere
    than on that branch nothing is special, and there is only what the last press did not do, below the icon that can be pressed again.
  - The icon that stops is the one that stops the writing of a commit message, so that one sign means one thing. Its name is
    told by the pointer and to a screen reader.
  - The way back is named by where the user came from, whatever that is, with an arrow that is bent. The straight one is the
    way to the list right above, and the undo arrow discards changes in VS Code, which nobody may fear here: uncommitted changes go along.
  - The edge and the ground have the color of the product, as the picked commit has: it is where the user is. The color of the focus stays
    for what has the focus.
  - The line lights up once when the branch was just checked out, by whomever, and not when the page is opened on it. The light begins with
    the first drawing of the line, which waits for a scroll or a press. The page is drawn anew at any moment, so the light goes on from where it was. It is left out where motion is to be reduced.
  - A screen reader is told of it once by an element beside the page that no drawing replaces. The element is empty again as soon as the user goes
    elsewhere or to another page: it would say what is not so, and pass over the next arrival, whose words are the same.
  - Where the button of the line goes, as when the branch to go back to was deleted, the icon has the focus. It would fall to the
    way to the list, and the next press of the same key would leave the review.
  - Names have the shape that they have in the graph, a label with an icon, since a name in a sentence is passed over: in color for
    what is checked out and gray for where a press leads, with the icon of a commit when the user came from no branch. The
    graph has the same shape in its own style.
  - While git is at it, a name that does not fit beside the words goes below them, and the icon that stops stays at the right.
  - The way back goes below where both do not fit beside each other, since a name says more than a short line. Only then are
    names cut, and words never.
- The host tells the commits with the oldest first; the page shows the newest first, as every history does.
- A box says what was viewed, on GitHub too. Only the files of all changes have one, since GitHub knows of a file for the
  whole pull request alone, and none has one where the server cannot tell.
- The box of a folder is for the files in sight below it: a press must not mark what a filter hides, and the pointer is
  told how many are left out.
- A file of which GitHub has not told whether it was viewed can be marked all the same, alone or with its folder: the answers
  take a while in a large pull request, and of its last files GitHub never tells. Its box is dashed until then, since an empty
  one would say that the user has not viewed it, and its row says so to a screen reader. A second press takes the user's own
  mark back, and nothing waits any more. On a folder of which all was viewed, a press takes that back for each file in
  sight, also what GitHub had as viewed.
- A file without a text to compare opens nothing, and its row says why by the pointer.
- The word `Hide` stands once before the filters, so it is taken from the beginning of their names.

### Sending

- What differs from GitHub waits and is counted at the foot. A tick that is taken back waits no more. A message waits as
  well, and so does an approval or a request for changes that is chosen: the foot never says that there is nothing to send beside
  a button that can send. It follows each letter without a new drawing, which would end the writing of a letter that is
  put together from several keys.
- A review that asks for changes needs a message, and one that only comments needs one or something that waits: GitHub
  refuses the first and the second would say nothing. Nobody can approve a pull request of their own.
- While it is sent the button keeps the focus and does nothing, and the foot says so also when the form is put away.
- The foot says what became of a press until the next one, until another pull request, or, when all has arrived, until the
  form is opened again: what arrived, by its parts, and why the rest did not. "Sent" is said only of what arrived.
- The message and the verdict are the host's, as the ticks and the comments are. The page says `draft` at every change and
  shows what it is told, also while the user writes: the host tells one only when it is another than the page has said,
  as after a review has arrived. So a review that is on GitHub is in no form.
- `turn` ties what the page says to what it shows. What is written into a field, and a press on a button, that were drawn
  for a draft before the last one count for nothing: a letter that was put together meanwhile would else bring the
  former message back.
- The form closes once nothing waits any more, and stays open when something was not sent.
- Before the time that the host names the button does nothing and the foot names that time, in whole minutes and never too
  early. The page is drawn again by itself at that time.
- While newer commits are not shown, the form says that the review is for those that are, and that marks stay. Marks alone
  can then not be sent, since GitHub would mark files that the user has not seen. An approval can, and the form says that
  it is not for the newer ones.
- The field for a message takes no more than GitHub does, and says so once it is full: what is typed or pasted beyond it
  would else be gone without a word.
- VS Code keeps of each pull request whether its form is open, while the page is away and while another one is read.
  `Cancel` puts the form away and not its text.

### Texts of others

- The description comes as HTML that strangers can write. It is read into a document that runs and loads nothing, and
  only the kinds of its elements that are on a list are built anew, without an attribute. A script, a style and a drawing
  are dropped with what is in them; any other element gives way to its words.
- A picture is its words, since showing it would tell a server who reads the pull request. A link is a button that asks
  the host, and only for `http` and `https`; its address is told by the pointer, since its words can say anything.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker. What is drawn is seen in the scenes of the
preview, since no package that imitates a browser is used.

### AC-pr-view-model — what the page knows

- The pull request beside the list; the files of what is picked, of another one and of new commits; what is hidden;
  which files have a box; what was not sent, the message and the verdict among it, and to which pull request it belongs.

### AC-pr-view-folders — folders and the names of filters

- A folder with all, some and none of its files viewed, and with one that is not known; what a press on it marks; what it
  counts of the files below it; the rows of open and folded folders with their places; the names of filters behind `Hide`.

### AC-pr-view-lists — the rows of a long list

- Which rows are drawn at the top, in the middle and at the end, and when a scroll needs others; where each key goes, with and
  without folders.

### AC-pr-view-branch — the icon and the line for the branch

- What the icon says in each state and when it can be pressed; what the line and its button say in each state; that both are of the pull request that is shown.

### AC-pr-view-arrival — the arrival on the branch

- When it begins and when it is over, for the light and for a screen reader.

### AC-pr-view-sending — when a review can be sent

- Each verdict with and without a message, and with and without something that waits; what the foot names, which is
  something whenever a review can be sent.

### AC-pr-view-end — what became of a press on `Send to GitHub`

- What is said of each end, with and without new commits; the time from which it can be sent again;
  marks that wait for newer commits.

## Last Updated

With every change to what the page draws or says.
