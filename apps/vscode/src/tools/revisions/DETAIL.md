# revisions — Details

## Requirements

A version of a file that git has opens in the editor like a file, with its language and its name,
and beside another version. The parts of the extension that list versions share this, so that no
two of them open the same version differently (card `len-20`).

## API Contracts

- A document of the scheme `plumbline-revision` names its worktree by git folder, commit and path,
  or nothing, for the side of a comparison that has no file. The scheme and the form of the query
  stay as they are, or documents that VS Code restores would be lost.
- `shownFile` tells others which file at which commit a document shows, so that nobody else reads the query. It names none while
  the document only says why it could not be read: its lines are not those of the file.
- One that cannot be read says why. The reason is ours and never git's text, which may hold a path
  or an address. A path that is not UTF-8 is known only as it was decoded, and git cannot be asked
  for that one; this is said, since the version is there. A binary file says that it is one, how large it is and the id
  of its content: two versions of one size would else look the same. Whoever knows the id puts it into the address, by which the contents of a comparison are read together; else it is
  computed from the bytes, which are read by then. One that VS Code restored before its
  repository was known is read again once it is.
- `compare` is the only place that opens a comparison of two documents, for every feature: whoever opened one alone could
  forget the permit to fetch, and both sides would say that they are not here. A test looks for others.
- In a partial clone git fetches contents by itself when it reads them, and may ask for a password then. It may do so only for
  a document that a command of the user opens, which `permitFetch` tells right before. One that VS Code restores in a new
  window, or asks for again by itself, is read without a remote, and says that its version has not been fetched yet.
  Whoever opens a document and forgets to call it shows these words and asks no remote.
- One press asks the remote at most once. When the fetch fails the document counts as not pressed again, and says that
  its version could not be fetched: else VS Code could make git ask for a password by showing the tab once more.
- What is known of a document ends when it closes, since a window opens new ones for as long as it is there. Its content is in
  the clone then and is read without a remote.
  - Only a document that says `isClosed` was closed. VS Code tells another language for a document as a
    close and an open, and does not ask for its text again: a press would have no effect on one whose state was forgotten then.
    The list of the open documents tells the same, but VS Code makes it anew for each question: a comparison of 6,700 files has
    13,400 documents, which close one by one, and every extension of the window waits meanwhile.
  - A press does not end as soon as the content was read. VS Code may have asked before the press as well, and that answer would
    come last and say that nothing was fetched.
- The user can press while VS Code restores the same document. It asks for a text, opens the document some time later, and
  takes no notice of a change before that. So whether a document was pressed is looked at again when a reading fails, and
  when the document opens.
- A document that stands open unread is a single line, on which VS Code puts the cursor. Whoever opens one at a line calls
  `selectOnceRead` before, which chooses the line again when the content comes.
- The patch of a commit is cut at 2 MiB, with a last line saying so.
- A document that opens alone has the short commit id and the name of the file as its path, because
  VS Code takes the language and the name of a tab from there.
- The two sides of a comparison have the whole path that the file has on the disk. VS Code looks for the folder of the
  workspace by it, although the scheme is another one: with a path that begins at the repository, the list of the
  files hides the folders that all of them share. Where VS Code opened the repository under another path, through a link, it finds no folder and
  hides them still. What a document shows is read from its query alone, so one that VS Code restores with a shorter path is the same.
- The commit is not in the path. VS Code tells from the paths what
  became of a file: unlike ones are a renamed file, and a side that is missing an added or a deleted
  one. Whoever knows only the commits and the paths of two versions calls `compareVersions`; the newer side can be the document of the file itself. With the commit in them every file would look renamed, and an empty document would be
  the old name of a new file.
- VS Code draws a comparison side by side only while it is wider than 900 pixels, a setting of the
  user's, and else in one column. An extension cannot ask for it.
- A comparison may have no base, as for the first commit of a repository: its left side is empty then.
- `openChanges` can bring a file into sight at a line. The public command `vscode.changes` cannot, so it calls
  `_workbench.openMultiDiffEditor`, which is of VS Code's own features and promised to nobody. It calls it twice: once to open the
  files, and once more for the place when VS Code has drawn one of them.
  - VS Code 1.151.1 waits one second for the comparisons of a tab that opens. With a place in that request it then looks for the
    file among those that are there, and all of them come into the list together, once each is computed or has had a second of
    its own. The second of a file that the commit deletes begins a moment after that of the tab, and such a file waits in one row
    with all others. So while one deleted file is not compared in time the list is empty, and the tab shows an error in place
    of the files. The command still succeeds, so nobody could take another way. Many files or a busy machine lead to it, and
    so does one file of 20,000 changed lines beside one deleted file.
  - So when one of the files is drawn each is in the list. `visibleTextEditors` tells it, and nothing
    is asked in turns. An editor that was there before the opening does not count: it is of another tab, or of the comparison
    that is replaced. A binary file has a text here, so it is drawn as well.
  - Both requests name the same `multiDiffSourceUri`, by which the second goes to the tab that is open. Each opening has
    a source of its own, because VS Code shows for a known one the files that it had then.
  - The source is the resource of the tab. Whoever wants a button of the manifest there gives a name of its own scheme, and has
    it back as the argument of a press. VS Code keeps it with the tab over a restart. With such a name this command is called
    without a place too, since the public one takes no name.
  - The second one would take the user back to the tab. So it is not made once they went to another tab or group, closed the tab
    or opened another comparison, also when they come back: the files are then where they left them. Nothing tells whether they
    went to a view outside of the editors, and nothing takes the request back from VS Code: who leaves right after a file was drawn is
    brought back once.
  - The caller is answered when the tab is open, and does not wait for the place.
- When that command fails, the public one opens
  the same files from the first one on. Nothing else is lost by it: in VS Code 1.151.1 the public one drops the file on the
  disk that it is given, so `Open File` in the head of a file opens the version that is compared by either. A
  file that is not there after the commit cannot be brought into sight, and the first one is.
- `pageAround` chooses what opens at a press: every file up to 1,000 (`OPENED_FILES_MAX`), and else those before and after one file, in the order of git, or the
  first ones without it. VS Code makes the documents of all files before it shows one, and its window stands still meanwhile: 2 seconds with 1,000 files, 14 with
  3,000 and 76 with 6,700 on a busy machine, since its own statistics of edits (`telemetry.editStats.enabled`) go over all open documents with each one that comes. It has
  no way to add files to a comparison that is open. So nothing opens all of them, and the others come a page at a time. The limit and the rules are here because a
  commit and a pull request need the same.
  - `turnPage` begins a page at a multiple of the limit, wherever the first press began, so that the way back leads over the same pages. Some files can come twice then, and
    none is left out.
  - `pageTitle` says which files are open, behind the number or the id: VS Code cuts a long title at its end, and whoever turns pages looks at just that. `wholeTitle` gives the title of
    the tab with all files back from the name of any of them.
  - The tab is named by `cutName` with what its feature finds the files by and with which are open, under a scheme of the feature's own. The manifest shows a button for each side by
    the end of its path, `.first`, `.middle` or `.last`, because a condition can read nothing else of an address but its scheme. Nothing else is
    remembered, so the buttons work in a tab that VS Code brought back with its window, and each of two such tabs opens its own files. `readCutName` gives what is told
    there, and the feature checks each part as if it were forged.
- `openInPlaceOf` opens such a page where another one stands, and never has the files of both open: with both a change took 9 seconds in place of 4. VS Code does not
  tell the source of a tab, so it is found by its title.
  - A tab in italics is replaced by VS Code itself. One that the user keeps is closed before the new page opens, which goes to the old place then and is kept or pinned
    as the other one was. Whatever can fail is over before the tab closes. When it cannot be closed it stays, and nothing is opened.
  - The user can go to another tab while the files open. No command but the first one is run then, for each of them acts on the tab in front: the page stays where VS Code put it.
  - VS Code puts what opens into the group with the focus, and a press of a button above another group does not move the focus. So
    that group gets it first.
  - Its first file is in sight: the user goes on from there.
  - Limits: a group goes away with its only tab, and the page opens where the focus is then. Between two tabs there is none whose button could turn. Where two groups show the same page of
    the same comparison, a press can act on the other one, since both have one title.
- A submodule has no text on either side, so a comparison leaves it out. `openChanges` tells its
  caller when nothing is left to compare, because only the caller knows what to show then.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker. Two of them take the readers and the files of
`tools/blame-engine/history`, which the product passes in: with others they would not show what git fetches, nor what is opened.

### AC-revisions-names — what names a read-only document

- Revision queries round trip, and a wrong kind, commit id or field type is refused. A document is
  named by what follows the last `/` of the git path.

### AC-revisions-documents — what a read-only document shows

- The text of a commit or a file, also after every document of the worktree is closed; the
  reason when it cannot be read, and then no file is named; nothing only for the side of a diff that has no file.

### AC-revisions-fetching — when git may ask a remote

- In real partial clones, without contents and without folders: nothing is fetched for a document that nobody pressed, and
  that is said; a remote that is not reached is said too; what was fetched once is shown again after it was closed, without a remote; every place in the product that opens a document tells it.

### AC-revisions-pressing — a press while VS Code restores

- At each moment between the question of VS Code and the open document: the content, fetched once; one try for each press
  that fails; the cursor at its line. The press ends when the document closes, but not one that comes while an unread one closes;
  another language for a document ends nothing.

### AC-revisions-changes — the files of a comparison

- The two sides of each kind of change, with and without a base; the file and the line brought into sight in the same tab once one is
  drawn, and not when the user is elsewhere by then; the public command where the other one is missing; a submodule is left out; nothing is
  opened, and the caller told, when no file is left. One file alone, with a title by its sides.

### AC-revisions-limit — the files that are opened when they are too many

- Around a file, near either end, without it; the limit itself; the pages before and after from any start, none left out and the same on the way back; the title and
  the name of a tab, and a name that was forged.

### AC-revisions-in-place — a comparison in the place of another one

- Kept or pinned as the other one was, in its group and at its place, whatever has the focus; the other one closed before the new one is opened, and what is done when it
  cannot be; a user who goes to another tab or group meanwhile; which tab it is among several; none that has another
  title or is a document; the name of a comparison as the resource of its tab, also without a place.

## Last Updated

With every change to a document's address or to the acceptance criteria.
