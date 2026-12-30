# commit-details — Contract

## Requirements

A line is read together with the change that made it: who, when and why, what else changed, and the
pull request. The hover tells this for a moment; the side bar keeps it in sight while the code is
read (card `len-16`).

## API Contracts

- What the cursor is on comes from the blame: its line, what is known of the commit, or what stands in the way. Nothing here judges
  the state of a blame by itself, or two places would say different things of one line.
- While a blame runs the views show the progress bar of VS Code, and no text speaks of it.
- Nobody clicked for what the views show, so nothing here may fetch in a partial clone but a press.
- What a page needs that holds a piece of `Commit Details` has an entry point of its own, `piece`, which can be loaded in a browser.
- `Commit Details` shows one commit: that of the cursor line, or one opened from a history until the cursor goes
  to another line. One opened from a history is shown while another is pinned, too, and is then the pinned one. The pin keeps the one that is on the screen, also
  while that of a new line is still read, and is not remembered past the window.
- While no file is in sight but another tab is, such as the comparison that a row opened, every view
  keeps the commit it shows. It would else be emptied by the first press, with the next file still to
  open. Anything but a commit is not kept, or a view would wait for a blame that has long ended.
- Every view that follows the cursor uses `createStaleClock`: it runs once, from when what is shown
  became the wrong one, whatever is asked for meanwhile, and stops with a drawing or when nobody
  looks. A clock that started anew with each line would keep the first one in sight while a key is
  held. All have the same time, since views that change at different moments look like different commits.
- What is read of a commit is asked for once while the commit is shown, also when it fails, as each
  redraw would start git; another commit, a change of the repository or the view coming back asks again.
  The page changes to a new commit once its names and its message are there. When the clock has run out it no
  longer waits for both: it shows the names, or an empty page with progress. Longer than that the
  commit of the line before would stand under the new line, and its buttons would act on it.
  A commit that is read again keeps what was read of it before until the new answer is there.
- The files of a commit that nobody can see any more are no longer read. Its message is, because the
  hover shares that read, by `commit-facts`, and may be waiting for it.
- It is a page that this module draws, because no list of VS Code can hold a message of several
  lines. The other views are lists of VS Code, which bring keyboard, screen reader and icon themes.
- The page is given whole pieces of HTML, not values: what draws them would else be a script in a
  text, which neither the type check nor a unit test sees. The host sends one only when it differs
  from the last, at most every `SIDE_BAR_POLICY.refreshMs`, and only while the view is visible. For the same
  commit the page keeps the opened message, the place it was scrolled to and the focus, which
  is found by what an element does and not by its place, since others may join before it.
- The page sends back that it is ready, or the name of an act with the key of what it showed. The
  host acts on the commit it holds, and only when the key is still that one's, so a page that says
  something else reaches nothing. Addresses are plain links that VS Code opens.
- Every text of others passes the gates of `safe-text`, which also writes the page and its content policy. The
  policy allows no remote content, and no style or script without the nonce. The picture of the author is embedded in the piece
  as `pullFacts` gives it, and only its size is decided here; another one comes as any other news of the commit.
  `innerHTML` is in `constants/pageScript.ts` alone, for pieces the host made.
- A piece that comes while the user holds a button of the page down is put in place once it is let go of. The script does by itself what
  `createPressHold` of `tools/page-kit` does for the other pages, since it is a text in the page and can import nothing; the reasons stand there.
- The icons come from the font of VS Code's icons and that of our own, the only files the page loads. A character of the
  font is written for each icon that is used, since the style sheet of the font holds all of them.
- The commit of the cursor's line is told with the row of the hover that the line can be older where a shallow clone ends. It stands before the
  pull requests here, since the view is mostly too low for what is below them. No number stands beside the author then: git gives every older line to that commit. A commit that was opened from a list is told without it, since it is
  about no line.
- The files of a commit are counted by kind. Above `SIDE_BAR.filesMax` only their number is told, because
  git gives the first ones. At the end of a shallow clone they are not counted: every file would
  look added. What cannot be read is left out, and without the names of the commit the view says so.
- `Changed Files` lists the files of the commit in `Commit Details`, by folder, and its head opens them all. It is
  folded at first: most lines are understood without it. Its title has the number, because VS Code hides
  the description of a folded view. So the files are read while either view is visible. Only this list shows how many lines
  changed, so they are counted while it is visible: once it comes into sight the files are read again with their lines, and their names
  stay meanwhile. When the clock has run out the list is emptied, or it
  would name the files of the commit before. A change of the repository has it read again. The row of a file names its commit and path, and opens only
  what the list holds. A submodule has no text to compare, so its row opens nothing and says what it is.
- Files are shown as a tree of their folders or as a list, as in Source Control, and with its words and icons. It is one
  choice for every place that shows files, and the setting `plumbline.files.viewMode` is all that remembers it: the
  buttons change the setting. Folders share a row unless `scm.compactFolders` is off, since somebody who turned that off
  wants a row for each. In a list the folder of a file stands behind its name.
- Letters and colors of the kinds come from a decoration of addresses with a scheme of this list alone;
  with the files' own addresses the marks would also appear in the explorer. At the end of a shallow
  clone the files have none, for the reason above.
- `File History` and `Line History` are one kind of list. The number of the pull request comes first, since a
  narrow list cuts what is at the end, and is taken from the end of the title. For the same reason its age
  stands before the title, and is short: `3d` is seen whole beside the longest title, and the tooltip and a screen reader
  have it in full. A history is read by when something changed. A row opens what its
  commit did to this file, under the path the file had there, so a rename does not end the way back.
  Where git named no path the whole commit opens, never the present path, which may be another file.
- A file under another path before was renamed or copied, which git does not tell apart here, so the
  tooltip says only from where it came. At the end of a shallow clone a row and a message say that the
  earlier history is missing; the commit there did not make the file or the line as far as is known.
- The commits at the top of a visible history are looked up in one job, `SIDE_BAR_POLICY.historyLookUpMax` of them; the
  others show their stored answer or the number in their title until they are opened. The commit that was opened or pinned
  is watched as well, or its lookup would end once the cursor is elsewhere.
- The history of a line takes seconds in a large repository. It is read once the cursor has rested for
  `COMMIT_READS.restMs` and ended when it moves on; until then the commit blame names stands alone. That commit
  is right for its line, so the time that a wrong one may stay counts anew from there, while the
  progress goes on until the history is whole. A bar ends when its view goes out of sight, and moves again when it is back and
  still waits.
- `Line History` also shows the history of a whole function when its authors are pressed above it (card `len-27`):
  one more view would be empty nearly all the time. The name of the function stands beside the title, by which
  it is told from that of a line. It begins at `HEAD`, not at the commits that blame names, since lines that are
  gone now were part of the function too. Which lines of `HEAD` they are is asked with the text of the editor.
- It gives way to the line of the cursor once that goes to a line outside of the function. The cursor often stands
  elsewhere when the authors are pressed, so where it stands then ends nothing. Its lines follow every edit, and so
  does the place where the cursor rests: VS Code tells of an edit first and of the cursor later. A function that
  was deleted, or whose lines were all replaced at once, ends it, since the commits of what stands there then would
  be shown under its name. Lines that are put in
  at the end of its last line stand below it and are not its own (`wholeLineEdits.ts`), or a function that is
  written behind it would be shown under its name.
- Limits of that: a lens that is pressed after an edit, before VS Code has asked for new lenses, still has the
  lines from before it; a reload from disk that changed lines above and below comes as one edit and ends it, although
  its own lines are the same; an undone deletion does not bring it back.
- It ends as well when every tab is closed, unless it is pinned: no cursor is left then that could leave it.
- git walks to the beginning of the history for a function that hardly changed, so the commits are shown as they are
  found, and no number is looked up before the end. A history that is read once more keeps its rows meanwhile.
- While a comparison covers the file the histories keep their rows, but one that still waits for a blame
  follows the cursor all the same, or its progress would have no end.
- The rows are written again only after an answer about a pull request or when the minute changed: the
  views are drawn at every move of the cursor, and 200 rows are too much for that.
- In a partial clone the history of a file is listed as far as it is known without its contents. Where
  the file may have come from another one, a last row says so and fetches the rest when it is pressed;
  nothing is fetched before, since the list follows the cursor. When that fails the row stays and says
  it, and each press tries once. It has an `id`, or VS Code would take it for another row when its text
  changes, and who uses the keyboard would lose the place. For the same reason the first commit that came has that `id`
  afterwards, or the last one when none did; an extension cannot ask whether a view has the focus, so it cannot give it back.
- The history of a line or a function has no such part: git compares the contents of every commit for it. It fails
  as a whole, and its row fetches nothing.
- A failed history is not read again by itself, nor for a change of another repository. That of a file offers its command, which may fetch in a
  partial clone because the user asked.
- `Review Changes` stands beside each pull request of a repository that a remote of the worktree names, as
  the upstream of a fork. The reviewer refuses any other, so another's has no button. The remotes are
  read only when a pull request is not of the repository that is asked, and kept until the repository
  or a setting about hosts changes: git is asked about each remote, and nearly every commit has no need of it. The addresses are compared
  without regard to case, as GitHub does.
- Show in Graph goes to the commit in the branch graph. The details there are drawn with the same pieces and leave it out:
  whoever reads them is in the graph already. In the histories it is in the menu of a row and no icon, since a row in a
  narrow side bar has room for three.
- A look-up that runs turns an icon; its words are the icon's name and tooltip.
- The button that asks again stands behind the text that is the reason to press it, and without one at the end of the row of the last pull request: an icon with a row to
  itself looks lost. In a narrow side bar the state goes below the number, and both buttons keep their place.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-commit-details-gates — what others wrote

- Hostile texts make no element and no attribute wherever they stand in the page.

### AC-commit-details-model — what Commit Details tells

- The author, the message, the counts and the pull requests of a commit in every grade and
  circumstance; tools that could do nothing are missing; limits and a shallow clone, at whose end the line can be older.

### AC-commit-details-page — how Commit Details is drawn

- Every button has a name, every icon that says something too, and no style or script stands in the
  piece; each state without a commit.

### AC-commit-details-selection — which commit is shown

- The cursor's, one that was opened until the cursor goes to another line, and the pinned one, whose pull request is
  looked up in the worktree that it is shown of, and once more when the pictures of authors are turned on. The commit of the cursor knows the line and the path that it has it at.

### AC-commit-details-reads — the files of a commit

- A failed read is not repeated for the same commit until the repository changes. The lines are read once somebody sees them, beside
  a read of the names that still runs, and a list that has them serves both.

### AC-commit-details-focus — what the page keeps

- The focus on what does the same, or on the page; never taken from the editor, and given back without a scroll. The opened message of
  the same commit and of no other.

### AC-commit-details-messages — what the page may ask for

- Only a known act on what is shown now, and only a commit the message named.

### AC-commit-details-view — when Commit Details is drawn

- Only on a change and while visible, also when the view is opened again; an answer about another commit
  is dropped; waiting is shown after a while; nothing is read twice for one commit until the
  repository changes; progress without words while a blame runs; the pin and its key.

### AC-commit-details-pieces — a piece of `Commit Details` in another page

- Told when the message is there, again with the files and with every answer about its pull request; an act
  only on the commit that is open; nothing about one that was closed; read again when the repository changed, by reads that no other view
  shares, since what forgets them also ends them.

### AC-commit-details-clock — when a view stops showing the wrong commit

- Once, from the first moment on; stopped by a drawing.

### AC-commit-details-history-rows — a commit in a history

- The number first and once, from the lookup or the title; the age before the title; the state in the icon and in words for a screen
  reader; where the file came from; what opens for a change, an addition, a deletion, a shallow end and
  a commit without a path; what the title of another may do to a row; the page of a pull request.

### AC-commit-details-history — the lists of the histories

- Read while visible, once for a place, late answers dropped, ended when the cursor moves on; the commit of
  the line at once; a cut list, an empty one and a failure say so; which commits are looked up.

### AC-commit-details-history-rest — the rest of a file's history

- One row below a list that may go on; a press fetches all of it once and keeps the list meanwhile; a failure says so and
  can be tried again; a press that is late, or of another view, does nothing. Afterwards a commit has the place of the row.

### AC-commit-details-files — the changed files

- Folders with a single folder in them share a row, or have one each; a list names the folder behind the file, and another
  choice draws the same files again without a read; each kind of change, a binary file and a submodule;
  the notes on a list that is cut, empty, unread or without a parent. The list follows the commit of
  `Commit Details`, is read only while one of both is visible, with the lines once it is visible itself, and opens only a file that it holds.

### AC-commit-details-icons — the icons of the page

- Each has the character that the font gives it.

### AC-commit-details-remotes — whose pull requests can be reviewed

- The remotes are read once, only for a pull request of another repository than the one that is asked, and
  again after a change or a failure; the button joins what is in sight.

## Last Updated

With every change to a view's content, the messages of the page or the acceptance criteria.
