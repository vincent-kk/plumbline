# blame — Contract

## Requirements

The blame answers why a line is as it is without leaving the editor, and never makes the user wait for git or GitHub to go on
typing. This document records the decisions behind it and the acceptance groups the tests bind. A name such as `len-6` marks one
decision wherever it is used.

## API Contracts

- Others show something of the same line or document beside the blame. It answers them by `cursor`, `documentOf` and `standInOf`,
  tells what changes by `onChange`, and does not know who hears it. Of a changed repository it tells before it reads anew, so
  that they can forget what they keep of it; of an edit it tells before the document.
- `FileBlameStyle` is owned here, because whole-file blame is drawn by it. The extension reads the setting by a word of its own,
  which the type ties to this one: it has to load without `vscode`, to which the entry point leads.
- No file here imports a `node:` module, and every dependency is passed in, so that the blame can be drawn outside the extension
  host, as the preview does in a browser; a lint rule keeps it so. A bundle still names such modules: the entry points of
  `blame-engine` and `git` reach them. Whoever bundles for another host replaces those and `Buffer`. Tests are free to
  import them.
- The line end stays empty until the author name has been read, then shows
  `<author>, <relative time> · <summary>`. An uncommitted line shows `You, <relative time> · Not committed yet` at once: what is not
  committed was changed by the user, so no name is read. The user is `You` there and in the status bar, by `nameInLine` of
  `tools/commit-facts`, and has the whole name in the card. In an editor with the column of commits there is none: the column says the
  same of that line already.
- git knows no time of an uncommitted line, so it is that at which the file was last changed (`changedAt`): the time of the file on the
  disk, and now while the document has unsaved edits. It is read once with each refresh of the document, never when the cursor moves.
  From an edit until the file is read again it is that of the edit, or a save would show for a moment when the file was written
  before. When it is not known, the text is `You · Not committed yet`.
- A file that no commit has is new when it is staged, or when git neither tracks nor ignores it. Every line of it is an uncommitted one, in
  the line end, the hover, the status bar and what is answered to others. git gives a staged one a table. Of any other it says the
  same as of a file that it ignores, so `isToBeCommitted` asks it once more, after such an answer alone and in a repository without a
  commit; a failure counts as an ignored file. An ignored one will never be committed, so nothing is shown there. Nor is
  anything in a file of `HEAD` that is gone from the disk, about which git is not asked. A new file stays one while it is asked about
  again, or its text would go and come back with each save. Whole-file blame, its column and the code lenses have nothing for
  a file without a table. The commit moves `HEAD`, after which the file has its ordinary blame.
- A summary wider than 50 columns is cut with `…`. A wide letter, such as a Korean one, takes two
  columns, as it does in most fonts of code; counted as one, such a summary would leave the window.
- The hover answers within `hoverAnswerMs` (300 ms) whatever git does: VS Code writes
  `Loading...` below a hover whose provider is silent for longer, and an open hover cannot be
  changed. An answer that arrived while the extension was
  busy is taken although the time is over: a timer runs before what waits behind it. The message and what else comes from git have `hoverLocalReadMs` (150 ms) of that, and
  what is late is left out. Without the names there is no hover that once, since a card without
  its author would look broken. Both numbers are policy values, not measured.
- A read the hover did not wait for goes on, and the last `hoverReadsKept` lines keep theirs, so
  the next hover has it at once. For the same reason VS Code's cancellation is not followed: the
  user who moves the pointer away often comes back. A read that failed or threw is not kept, and one that is still running when its line
  leaves the memory is ended, but for the names, which other lenses may wait for. A change of
  the references, of `shallow` or of grafts forgets the reads of the worktree: it may have brought
  a commit that a message names, or what was before a commit.
- The card of the hover is made from values, without `vscode` (`lib/hover/commitCard.ts`). VS Code
  gives a hover at most 250 pixels of height in an editor that is not very high, and scrolls
  the rest, so the card is planned: its lines are broken here, at 40 parts of the letters' size
  with wide letters counted double, and `chooseLayout` lets rows give way in the order of card
  `len-6` until a closed card fits. Both count with estimated widths and heights, because an
  extension cannot measure a text; a font much wider than usual may still make it scroll.
- Every card in an editor is as wide as its lines are planned (`strut`), also one of short texts. VS Code gives a hover no more width than
  its editor has and tells nobody how much that is, so in a split window the lines would break once more and the card would scroll. An
  empty image cannot be broken: it holds the width, and the card goes over the editor beside it. It floats in a paragraph of its own, since
  in a row it would take a height or make the row wider. The card of the status bar is in no editor and is 30 parts wide at least.
- The hover may run commands and draw images, so a text somebody else wrote (a name, a message, a
  title, code, a host) has one way into it. The type `Markup` stands for what is safe, only the
  functions in `lib/hover/markup/gates/` make it, and everything that builds the hover takes nothing
  else; the type check and lint rules stop any other way that is taken by accident; no type can stop
  one that is built on purpose. `escapeText` writes every sign of ASCII as
  an entity, for a line and for a tooltip alike, because VS Code reads the result three times: as Markdown,
  as HTML, and for `$(name)`, also inside attributes. A list of dangerous signs, or a backslash,
  holds for one of these readings. The preview checks where the links and images lead that VS Code draws.
- The links of a message each have where they lead as their tooltip. They are found in the whole text before it is broken
  into lines or cut, since a cut address would lead elsewhere. What becomes a link is decided in `commit-facts`.
- VS Code cuts a hover that is too long, tools and all, so a long message loses its links and then most of its text.
- The number of the pull request stands beside the author also when the title has it: a mark that is
  missing now and then looks like a mistake. In a narrow row the date gives way, then the name.
- An icon stands in a box with an empty image that is higher than the icon: in a hover with HTML
  VS Code centers icons on the small letters, a pixel too low.
- The hover answers at a position at or after the end of a line's text, on the cursor line of any
  editor that shows the document and never on an empty or blank line. With the column of commits it also answers at the beginning of
  each line, blank ones too, for that is what VS Code calls every place in the column. It says the same of the left half of a line's
  first letter, so the card comes there as well; nothing tells the two apart. Nor does VS Code say which editor is asked about: while a
  document has the column in one editor, the card also comes at the beginning of its lines in a comparison beside it. It asks for the cursor and not
  for the text drawn there: that text is one for each editor, and it is missing while the names are
  read or after they could not be, but VS Code does not ask for a hover a second time.
- While a blame streams, everything that acts on a line works on the lines that arrived: the
  hover with its actions, the lookups and what others show beside it. `shownTable` is the one place that chooses
  the table: the answer, else the arrived groups of a document without unsaved edits. File
  History then starts from the `HEAD` the running blame started from.
- The changed line is read from the two contents blame names, the ones the comparison with the
  previous change opens, so both show the same change. A line of a boundary commit has none:
  nothing here tells what was before it.
- An uncommitted line has the rows of the card of a commit: the user as its author, the time with a tooltip that says what it is, and
  `Not committed yet` in the place of the title. The picture is that of a commit of the user which was read before
  (`ownCommits`), else the figure; nobody is asked for one. The changed line is told against `HEAD`, once
  the table is of the file on the disk: git compares that file, and unsaved edits have other lines. Its read is kept by the mark of the
  file (`readFileMark`), since the next save has another change.
- The hover shows what is known of the commit's pull requests (cards `prt-4`, `len-24`), and waits
  for nothing. Where GitHub told a state, the state stands without a grade, since a merged pull request
  needs no `Confirmed`; only a doubt stays, as `Unconfirmed`. A number from the
  history has the icon of a merge before GitHub has answered, for it comes from one: another icon would change under the
  eyes of the user a moment later. Why a number is
  doubtful is a tooltip, since a row of its own would make the card scroll. A sign-in that is there but may not see the
  repository is told as that, and not as one that is needed: the two said at once contradict each other. The words are
  those of `pull-words`, so that whoever tells of the same commit says the same.
- At the end of a shallow clone git gives every older line to the commit at which the clone ends, so that who, when and which pull
  request can be wrong for the line. The card tells of that commit as of any other, and has a row below its pull requests that says so.
  The number beside the author and in the status bar stands for what brought the line and has no room for that doubt, so it is left out
  there. `readCutCommits` alone tells such a commit: `git blame` marks the first commit of a whole repository alike. It is read with
  every blame and kept with the table (`DocumentRecord.cut`), and everything that shows the table or acts on a line of it asks that one:
  when the clone is deepened, the table of before is shown until the new blame ends, and an end that was read by itself would already
  be gone. The line end, the column of commits and the colors of the heatmap say what `git blame` says, without a pull request but for a
  number in a title: in a shallow clone most lines are of the commit at its end, and a mark at each would hide the few that are not.
- A closed card leaves the empty lines of a message out, since it has room for two lines. An open one keeps the paragraphs
  apart, or a long message is one block that nobody reads.
- An open hover cannot be changed, so `Show all` and the button of the other pull requests hide it and
  have VS Code show it again at the cursor, which moves to the line for that: to its beginning beside the column of commits, where the hover was, else to its
  end. The view asked for
  holds for that one hover of that commit, and only for `hoverViewMs`, else a hover much later would come open; every other one is closed. The command is not in the manifest, since
  only a link of the hover has its argument.
- The hover trusts the commands it links to and no others. It allows HTML for its colors, its
  aligned icons and its pictures.
- The picture of an author is drawn as `pullFacts` gives it, and only its size is decided here. It is what is there at that
  moment: no hover waits for one, and one that comes later is in the next hover. The card of the status bar is made again
  with it. What is drawn has the same size with a picture and with the figure, so the row never moves.
- The watch of a document says that it shows authors, so that their pictures are loaded before a hover needs them: for the commit
  of the cursor line, for those that `commitsBeside` gives, whose hover opens once the cursor is on their line, and for the visible
  ones while whole-file blame is on, whose authors stand in the column.
- A picture is up to 37,000 characters of the text of a card. A card that VS Code would cut has the figure instead, before it
  loses the links of its texts.
- Turned off by its setting, the author has no place for a picture and none is asked for.
- A sign-in that is needed links to the sign-in command.
- GitHub is asked only about commits whose number is shown: that of the cursor line and those that `commitsBeside` gives for
  the visible lines. Both go in one request. A commit on another visible line shows none, so it would cost a request
  for nothing. While whole-file blame is on, a hover answers on every line: then the stored answers of the
  visible lines are read, and a hover has its own commit looked up once it has stood as long as the
  cursor has to rest, or a pointer that crosses the lines would ask about each. Until then the hover says
  that it is looked up, as it will be: it cannot be drawn again. That one stays watched until another
  hover or until its document is hidden, or its lookup would end with the next scroll.
- They are looked up `pullWatchDelayMs` (300 ms, not measured) after the last scroll or
  change, so that scrolling through a file asks about where it ends. With 100 ms, slow scrolling
  counts as a pause at every step, and a few new commits at a time go one request each. A document that is no
  longer shown is looked up no further.
- A reference change is passed to the tracer. So is a watch made again for a worktree, because
  the changes between the two were not seen.
- A background recheck starts once a document with a cached answer has been visible
  for one second, at most once per worktree, path, `HEAD` and options of the blame, runs through the blame
  scheduler, and stops when the document closes.
- The working tree check runs again when a document is saved, when its worktree's
  `HEAD` or references change, and when VS Code reloads a clean document from disk. Only a table that `HEAD` alone decides stays after a
  change of the references: that of a file which is saved as it is at the `HEAD` of now, and was not written since by its
  `readFileMark`. Without this each fetch threw away the tables of the files out of sight, of which only a few are read again, and
  whoever went back to one waited for it. For any other file git reads the index and a merge that goes on as well: after
  `git reset` its text is the same, so VS Code tells of nothing, and the lines of a merge that was given up would still name its
  commits. `HEAD` is read once for all open documents of the worktree. A
  change that leaves `HEAD` where the document's running blame started, while the
  document is clean, keeps that blame and the lines that arrived (card `bl-13`);
  restarting it would pay its time again. The reading of the marks after a blame is no running blame: a document whose table went
  meanwhile is refreshed. What came while it ran is judged by its answer: the document is blamed once more at once when
  the references changed and the file was written since or is not saved as at `HEAD`, and after `editPauseMs` when it was only written:
  a log that is written faster than it is blamed would else be blamed without a rest, 46 times in five seconds. The file is looked
  at again after news of the references because it can be written after they were told of: a rebase brings back what it put aside
  50 ms after them. A `shallow` or grafts change always restarts, because it can change the answer at the same `HEAD`.
- Where VS Code tells of a write, since it has read the text again, the first is blamed after `savedStateMs`, as a save is. The next
  one begins `reloadRestTimes` as long after it as a blame took, `editPauseMs` at most (`reloadDelay`): a file that is blamed
  quickly follows its writes, and one that takes long is blamed once a second. A blame that the next one replaces counts as well
  as far as it came: after a quick answer of the cache none would else come to its end while the writes go on. A wait that began anew at each write would leave
  the file without a blame for as long as it is written. A save, a letter and news of `HEAD` or the references wait for none of
  this, nor does the text of a new `HEAD`, which VS Code can tell after it.
- A write that replaces most of the text leaves no table that could follow it, and an answer of the text before it is not shown. So such
  a file shows its blame from the end of one to the next write.
- A `HEAD` move in a worktree forgets its recheck slots: the move ended every mask,
  so a `HEAD` that comes back is rechecked again (card `km-4`). The move is judged
  against the last `HEAD` read for any document of the worktree, remembered as soon as it
  is read so that a refresh that never settles counts too, not against the document's
  own record, so a file closed while `HEAD` left and came back is
  rechecked too, whether or not VS Code kept its closed document.
- A recheck slot also carries the worktree's mask era from the key memory. A changed
  `shallow`, grafts or git version ends the masks at the same `HEAD`, so the recheck of
  each path runs again; without the era a wrong shared answer would stay on screen.
- A watch that the system refuses or ends writes one line to the log, and another once it is open again.
  Until then `repo` looks at the files itself and tells what changed, so nothing is read again without
  a reason.
- The list of the status bar has one entry for each feature: those that have a place of their own in the window, which the
  extension names, and whole-file blame, the only one that is known here. The former can always be chosen, also without a file.
  Each has an icon of its own that never changes; that whole-file blame is on is told by a word beside its name.
- The second line of an entry in that list begins with an empty icon. VS Code draws an icon in the first line alone, so
  that the two would not begin below each other.
- The list of the status bar tells a failure first; without one it tells how the answer
  used the ignore file: `Ignoring revisions` when it was applied, `Ignore file invalid`
  when git refused it (card `bl-9`). The note is read from the answer, not kept as a
  status, so showing the document again does not refresh it.
- What is known of a document's blame is decided in one place, `blameState`: a table, a wait, a failure, or why there is none.
  The line end, the status bar and the commands all ask it, and so does what is answered to others by `cursor` and `standInOf`. Each that decided for itself would say
  something else of the same line as soon as a state is added. Lines that arrived come before a failure from the last try.
- Every read of a refresh ends with it, from the search for the repository on, and a wait counts from there: git can hang
  before a blame begins, and the file would seem to have nothing to tell.
- A file whose blame failed, or that had none, is asked about again when it is shown again or the window gets the focus, unless a blame of it runs: git
  can have failed for a moment, and a repository can come back or be made. `Blame failed` stands for every failure
  that has no words of its own, and `Check again` does the same without another tab. Only a file without a history has
  no status. Two failures cannot be told from what git says and look like something else: when every object is gone, the
  file has no history, and when the folder of the objects cannot be read, there is no repository.
- A file that was renamed is untracked until it is staged, and has the history of its old name from then on. Nothing
  tells of staging, so a file that was open before is asked about at those two moments.
- `refreshAll` refreshes every visible document and forgets the others, which refresh
  when shown again; the extension calls it when a setting that changes results changes.
- While the active document shows `Blame deferred`, the list of the status bar offers the
  fetch, and the context key `plumbline.blameDeferred` is set
  for the command palette. `fetchActive` asks the engine to fetch and blame the active
  document, at most once at a time per document, showing `Fetching blame data`; it then
  refreshes the document, or shows `Blame fetch failed` and logs the failure's kind.
  Closing the document cancels its fetch and says nothing (card `bl-10`). Until the fetch ends no other
  refresh, as after a switch of tabs or a save, says that the blame is deferred: the choice to fetch would be
  offered again and do nothing.
- A blame that throws, as over a file of git that cannot be read, ends as one that failed, so that no
  icon turns for ever. The log gets one line with the code or the name of the error: its message can hold a path.
- The lenses have one item in the status bar, which tells of the commit of the cursor's line (card `len-26`): the author, the
  time, and the number of the pull request that brought it, `Ann Example, 3 days ago · #12`. The state of that is for the
  hover and for a screen reader: VS Code draws an icon here larger than the text, and one in the middle of it breaks the line.
  Nothing stands for a number that is not known, also while it is looked up. A line of no commit has `Not
committed yet`. The name of the product, `Plumbline`, stands there only while there is nothing to tell: of a line
  that git says nothing about, which the tooltip says, and until something is known. The author and the time are
  made by what makes the line end, and the pull request is chosen by what chooses that in the head of the hover,
  so that no two places differ.
- The item is the first one on the right. A longer text grows into the empty middle there and moves no other
  item; between others, or on the left, it would push them with every line.
- The text is another one only once the cursor has rested for `statusRestMs` (150 ms, longer than a held key
  takes to come again) and the new text is known. The one before stays until then, also over a change of the file,
  but for `longWaitMs` (1,000 ms) at most: it names somebody who did not write the line. A
  move within a file whose blame is there begins that time anew, so the text stays while a key is held. After that time, and when the
  names cannot be read, the name of the product stands there. In one commit the text changes only with the time that passes and a
  pull request that is found.
- While something else than a file is active, such as the output, the item and its list are about the file that the
  user was in last, as long as it is shown.
- The tooltip is the card of the hover, made by the same code. VS Code asks nobody for a tooltip when the
  pointer comes, so the card is made ahead, once the cursor has rested for `COMMIT_READS.restMs` (300 ms): going through a
  file starts no git. What is read too late for it comes with a second one after `lateCardMs` (1,000 ms). The
  card is there only while the text is about the same line, by the key both have; otherwise the tooltip has the
  words of the item, so that no link leads to a commit the item does not tell of. Its links work as in the hover; those that open
  more of the card show the hover of the line, since VS Code cannot change a tooltip that is open.
- The first icon tells a state: it turns once the user has looked at a file and waited for `longWaitMs`
  (1,000 ms), and is a warning while something needs them. It stops when nothing was waited for during
  `turnsOnMs` (500 ms), since it would flicker while files are opened in a row. What is so is told at once in the
  tooltip and in the name for a screen reader; only the icon is late. The item is there as long as a folder is open.
- A press opens a list with the same entries in the same order every time. `Blame Heatmap` has the words of its command, so
  that either word finds it. It has a mark while it is on, in whatever file, and choosing it again turns it off. An entry that this file
  cannot have says why and does nothing. What needs the user stands above them with its reason and what
  can be done; a status without anything to do is no warning. The list is about the file that was shown
  when it opened. When it closes, chosen from or not, the focus goes to the editor. VS Code would give it back to the
  item, where keys do nothing, and would open the tooltip of the item after a moment, wherever the pointer is by then.
- Every status and line mark has a built-in codicon and no emoji (card `len-11`): the
  list of the status bar shows `$(icon) text`. That blame passed over
  an ignored revision is in the tooltip of the commit id, since the status bar shows it too. The icons per state are
  in `constants/presentation.ts`. Whoever writes a commit chooses its author and summary, and
  VS Code draws `$(name)` in code lens titles and pick lists as an icon, so a commit could imitate
  `Confirmed`. `escapeIcons` of `safe-text` writes the backslash VS Code takes for "no icon". The hover has a rule
  of its own, above.
- The line end has a color of its own, `plumbline.lineEndForeground`, and stands
  upright. It is on the screen all day beside the code, so it steps back: in dark and light
  themes a gray of 45% opacity, which mixes with whatever is behind it and so steps back about as far
  in every theme (contrast of 2.0 to 2.7 to 1 in the themes of VS Code). The color of code lenses
  has 2.9 to 6.9 there. At 40% a gray light and dark themes could share has 1.4 in light ones, too little to read. High
  contrast themes promise a contrast, so there it is opaque, above 4.5.
- Whole-file blame (cards `len-13`, `len-19`) is off until the user turns it on, by `Toggle Blame Heatmap` or the list of
  the status bar. Then it is on for the window: in every file in sight and in each that is opened later, until it is turned
  off from any of them, since whoever reads by age goes from file to file. A window begins without it. It can be turned off
  from anywhere, but on only from a file with a blame, also from a comparison of one: elsewhere it would
  seem to do nothing. It draws age bands over the whole file, one decoration type per band with merged ranges only, for
  changes up to 7, 30, 90 and 365 days old and older, and one for uncommitted lines, more intense for newer changes.
  - The bands stand left of the line numbers, in the margin breakpoints use. An extension can
    draw nowhere else left of the text, and a border of the line would cover its first character.
    VS Code gives breakpoints another column of that margin, so neither hides the other, but the
    margin gets one column wider while the file has a breakpoint or the pointer offers one.
  - A band is an image without a size of its own, so it fills lines of every height and the bands
    of neighboring lines touch. Only the space of a code lens interrupts them, because it belongs
    to no line. The decoration covers whole lines, else a wrapped line has a band beside its first
    row only.
  - The same colors stand on the scroll bar, for windows without the margin
    (`editor.glyphMargin`). They are in the lane of errors and warnings, which VS Code draws over
    them; in the other lanes they would hide the marks of changes, search results or the word
    under the cursor.
  - An image cannot take a theme color. So the colors are fixed for each of the four kinds of
    theme, by the shades of `tools/palette`, and the decoration types are made again when the kind
    changes. There are no theme colors for the bands: a user who set one would change the scroll
    bar and not the band beside the line. So the bands do not follow `plumbline.accent` either, which a user can set for the pages.
  - The band of uncommitted lines is broken as well, because a state is never told by color alone;
    age is a degree, not a state.
  - The sides of a comparison show neither the bands nor the column of commits: they would stand between two texts that are
    compared. VS Code gives such an editor no column, by which it is known; an editor of
    its own can get its column a moment after it was told of, and is drawn then.

  Whole-file blame has two styles (card `len-26`): the bands alone, in which the cursor line has its text as ever, and the bands with
  a column of commits left of the code. The bands alone are for looking on quietly; the column is for going through a file and
  reading who changed what, when and why. The user changes the style by the button at the top right of the editor, by
  `Toggle Commits in Blame Heatmap`, or by the setting `plumbline.fileBlame.style`. The button is there as long as whole-file blame is
  on. In a file that is known to have no blame and in a comparison there is none. It stays while the blame of a file
  is on its way, or it would go and come back with every file that is opened. The setting alone decides, in every file; the button and
  the command change it, and what is shown follows once VS Code tells of that. The command turns whole-file blame on, with the
  column, when it is off, since a key bound to it must not do nothing. A word that the setting does not know is the bands alone.
  - A commit is told once, at the first of its lines below each other, and the others leave their place empty. The same text at every
    line, behind code that ends elsewhere each time, cannot be looked through: nothing says where a commit begins, and the
    eye finds no edge to follow. A thin rule above each line where the commit changes says it a second time. Lines that blame has in
    two groups are one run when they have the same commit, and a file that is scrolled into the middle of a long run tells of it only
    by the hover.
  - Every line has the same room, whatever stands in it, so that the code begins at one place: the age, the picture of the author and the
    title, in widths of a letter (`PRESENTATION.commitColumn`). How many letters of a title there is room for is the user's choice, by the setting
    `plumbline.fileBlame.titleWidth`: more of them say more, and move the code further to the right. A title that is wider is cut, but keeps the
    number of a pull request at its very end (`cutBeforeNumber`), by which the change is found on GitHub. The lines of a slow blame that has not reached them have it too. While
    the blame of unsaved text is on its way the room stays, empty; else the code would go aside under the hands of whoever types. For the
    moment until a new line is drawn, a frame or two, its code stands at the left.
  - All cells are before the line and none behind the same place: the cursor at the beginning of a line, the code lenses and the lines
    of the indentation go by where the first letter is. VS Code orders what is before a line by the names it gives the
    decorations, so they are made until the names have the order of the cells (`createColumnTypes`).
  - VS Code draws a text before a line at its first row only, so the next rows of a line that wraps would go below the column. Where
    `editor.wordWrap` is not `off` for the language of a file, as in Markdown by default, it has the bands alone. What a user changes for
    one editor by `Toggle Word Wrap` no extension is told, so there the rows go below the column until the user turns that back.
  - The button is there in a file that wraps too, since a user who misses the column looks for it at that place. The button and the command
    say there why there is no column, and offer to turn word wrap off for the language in the user's settings. Nothing is written without that
    press: it changes every file of the language, and not only what Plumbline shows. Nor is `Toggle Word Wrap` run for the one
    editor: whether the user has done so already cannot be known, and it would then turn the wrap on.
  - After the press the column is there, whatever the style was before. The settings of a workspace count more than those of the user. When they wrap the
    lines again a message says so; else the press would look as if it had not been heard. Hiding the column leaves the setting as it is.
  - The picture is the one every view has, and a figure until it is known; the column is drawn again when one comes. That the watch
    of the document says that it shows authors is enough: `pr-trace` finds out whose picture is missing, and asks about one commit
    of each. A user who wants no pictures has no place for them. VS Code puts a picture
    on the line on which the letters stand, where its middle is above theirs, and has no option for that. It writes `textDecoration` into its style as it is, so the
    height goes with it (`pictureDrop`). Should VS Code refuse that one day, the picture stands on that line again and nothing else is lost.
    One that is higher than the room above the line would push the code down, so it is as high as the letters, or less where the lines are close together (`pictureSide`).
  - The size comes from `editor.fontSize`. `Editor Font Zoom` makes the letters larger without that setting, and no extension is told of it, so
    the pictures stay as they are.
  - The place and what is told in it are drawn apart. The place is one empty cell before every line of the file, all of one decoration without
    options of a line, which is what card `len-3` allows for a whole file. What is told lies over it, each cell by itself: it goes back
    to its part of the place and then to the end of that again, so that a line is as wide with any of its cells as without. A line
    that is kept at the top can lose one and keep another, since VS Code drops the look of a text that no line has any more.
  - The place is at every line because VS Code keeps lines at the top (`editor.stickyScroll`) from anywhere in the file. It draws such a line
    once, and not again when its decorations change, so a place that came with the line would come too late. Which line will be there
    is not guessed: that takes the symbols of the language, a time to ask for them, and the numbers of lines that move meanwhile.
  - VS Code moves the places with the text. When lines come or go they are all passed again at once, since a new line has none and a line that
    was joined to another one brings its own into it. A letter, a scroll and a jump pass none.
  - A line that was at the top before the column came stands left of the code until another line takes its turn: when the column is turned on, and
    when a file is opened deep inside of a long function and its blame comes later. What makes VS Code draw it again is a change of
    the editor's options, and those outlive the file: the next tab in that editor would have them (`src/__tests__/editorOptions.test.ts`).
  - Once no editor has the column its decorations are disposed, and not only emptied: the lines at the top would keep the empty place.
    So it is when the user wants another width for the titles, or pictures or none any more: all editors get new decorations, without a new blame or
    names that are read again. A line at the top stands left of the code then, until another line takes its turn.
  - A line that is kept at the top tells its commit if it was near when VS Code drew it. After a jump it has the empty place, and after
    a long scroll it can keep only a part, such as the age, until another line takes its turn. So it is with the empty place itself
    when one of two editors beside each other loses the column.
  - Ages are told anew after `FILE_BLAME.agesKeptSeconds` (60), but only when the column is drawn for another reason, a scroll among them:
    no clock runs for it, and a file that nobody touches keeps the words that it had.
  - The colors are those of a theme: the texts have that of descriptions, and the rule that of the lines beside the rows of a list.
    The usual color for the lines of the indentation cannot be seen in light themes (contrast of 1.02 to 1), and borders stand out
    like the code in high contrast ones. This one has 1.4 in dark and light themes and in light high contrast, and 2.1 in high contrast.
  - What the column tells stands at the lines inside the visible ranges and `FILE_BLAME.marginLines` (100) around them (card `len-3`). It is
    passed to the editor when the table, the text of the document or a picture changes, and in a scroll once fewer than
    `FILE_BLAME.slackLines` (50) of these are left on a side, not at every step and not when only the cursor moves.
  - The bands are passed to the editor only when the table or the kind of theme changed, not on scrolling, because they cover the
    whole file. The names of every commit of the file are read in one call when the bands are drawn. While whole-file blame is
    on, the hover answers at the end of every line.

- The tools of the hover are icons with tooltips, in groups for the commit, the file and GitHub
  (card `len-20`). A tool that could do nothing is left out: the comparison on a line of a boundary
  commit, the page of a commit while no GitHub repository is known, all that is about the commit on
  an uncommitted line, and the comparison and File History as well in a file that no commit has. A link of the
  hover, or one that another feature makes, carries the document URI, the line and the commit shown
  there. The text stays on screen while `HEAD` moves or lines are inserted, so a command acts
  only while that line still has that commit, and Open Commit opens the commit of the link;
  else a link shown for one commit would act on another. The other actions on a commit then say
  that the line has changed, but not while the line's commit is still unknown. Only a call
  without a link acts on the active editor's cursor line: a link that is malformed, or whose
  document is closed, does nothing. A forged link reaches nothing but the commands' own checks.
- Copy Commit ID, Show in Graph and Open Commit on GitHub act on the commit of the link, as Open Commit does,
  because a commit stays what it is when the line changes. Open File at This Commit is a command without a tool: the right
  side of the comparison shows the same, and often it is the file as it is now. It needs the
  path and the place that blame gives the line, so it tells that the line has changed. A line that is not committed has nothing
  to act on, and they say so.
- On an uncommitted line Compare with Previous Change opens the file as `HEAD` has it, under its path there, beside the document
  itself, with its unsaved edits. A line that was edited a moment ago has no version before it until its text is blamed.
- Compare with Previous Change opens VS Code's diff of the file at the line's previous commit, under
  its previous path, against the file at the line's commit, with the cursor on the
  line; a line without a previous commit diffs against an empty document. `git blame` marks the first commit of a whole
  repository as it marks the end of a shallow clone, so only the list of the clone tells which one lacks what was
  before. File History
  lists the file's commits from the document's `HEAD`, newest first and through
  renames, at most 200 with a last item saying there are more; choosing one opens it
  as Open Commit does. The documents and comparisons are those of `revisions`.
- A document that shows a version of a file has the text at the line end, the hover and the item of the status bar as a file has them, so
  that both sides of a comparison answer. `sourceOf` alone tells from the address what a document shows: the file on the disk, a
  file at a commit, the text of the index, or nothing.
  - The addresses of the scheme `git` are written by VS Code's own git extension (`{ path, ref }` as JSON, read in VS Code 1.151.1),
    which promises nobody their form. What does not fit has no blame and no line in the log. The `ref` `~` is the index for a
    staged file and `HEAD` for another; both are blamed by the text of the document, which gives the right table for either.
  - It is read when its editor becomes the active one or a hover asks for it, never for being in sight: one tab can hold 1,000 files
    with 2,000 such documents. The first hover waits `hoverAnswerMs` for that and as long again for its card, so that VS Code can show
    `Loading...` once.
  - One of a commit never changes, so no move of `HEAD` or of a reference has it blamed again, and nothing rechecks it. Only another
    `shallow` or grafts file gives its lines other commits, as when a shallow clone is deepened, and then it is blamed again. So its worktree
    is watched too: no file of it need be open. Its record has that commit as `head`, where File History
    begins. `HEAD` in an address is the `HEAD` of the moment at which the document is read.
  - One of the index is blamed as an unsaved text is, and again when git moved something or the text changes. A line that no
    commit has gets no time there: git keeps none that is meant to be read, and that of the file on the disk can be later than the true one.
  - `cursor` stays with files (`shownFileEditor`), because a row of the side bar opens such a comparison, and the list would change
    under the user. Everything that is about where the user is asks `shownEditor`. Whole-file blame, its column and
    the code lenses are of files alone.
- `Open PR` opens the page in the browser. For an open pull request it also asks GitHub again,
  because the state of an open one is never stored (card `prt-9`). `Copy PR Link` puts the
  address on the clipboard. Both say so when no link is known for the line, and while its blame is not there they say that instead: the link may well be known then.
  They and the command that reviews the pull request of a line also say when a shallow clone ends at its commit, since the line can be older
  than that pull request. They act all the same, for the commit is the right one of newer lines. A link that names the commit does not
  say it, since the card it stands in has.
- `Open Commit` also takes `{ uri, commit }`, a full id beside an open document whose worktree
  has it, for the file history and the hover's link to a reverted commit.
- An edited document (card `bl-11`) moves its table along every change event at once:
  a change event's changes apply from the bottom of the document up, and in a line from its end, whatever order
  VS Code tells of them in, since it promises none; each is in the
  coordinates before the event; inserting or deleting whole lines moves the table, and
  any other change marks the lines it touched uncommitted. An edit that leaves an empty
  line after the final line break drops that line from the moved table, because blame
  does not count it. A moved table whose line count still differs from the document's is
  dropped and the unsaved text blamed at once. So is the table when one change writes several lines in the place of
  more than half of the file. VS Code joins 1,000 replacements or more into one change, from the first place to the
  last, and tells of other line endings as of a new text: such a change says nothing of the lines in it that are the
  same as before, and to call them not committed would be false. A smaller change is taken at its word, since the whole
  table would go for a few lines that a person replaced.
  `editPauseMs` (1,000 ms) after the last change, the unsaved text is blamed through
  `blameContents`; a newer change cancels that run, and its answer is used only while
  the document still has the version it was asked for. A blame at `HEAD` that ends
  while the document has unsaved edits is not shown as it is; the unsaved text is blamed
  at once instead, and not once more after the pause. Until that answers, the table of `HEAD` is moved along the edits
  since its blame began: in a large file, whoever goes on typing right after opening it would else see no blame
  until they rest. One that began with unsaved text, or cannot follow an edit, gives no table, nor does one
  whose file was written meanwhile, since git can have read the text of before or after the write. Only UTF-8 documents (with or without a byte order mark) are blamed from
  their text; others keep the moved table until they are saved. Where the table went, every place says that it waits, and
  `Save this file to see its blame` once no blame can come before that. Of a file that git does not know it says so,
  edited or not: to save it would change nothing. Saving takes the
  saved-file path. An undo to the saved text or a reload from
  disk moves and draws the table first and then refreshes, so the old table never stands beside the new text.
- Whether a text is the saved one is told apart from the text, and often after it. VS Code tells of a first letter,
  of an undo past a save, of `Revert File` and of a change on the disk in the same way: the text is another one and the
  document is clean. A first letter is followed by an event without a change once the document is dirty, after up to
  48 ms as far as was measured. So the table moves at once, and a refresh waits `savedStateMs` (100 ms) for that event,
  which cancels it. Without the wait the first letter would start a blame of a file that nobody saved, whose answer
  belongs to another text. A save needs no wait, since it is told by an event of its own.
- The wait can be too short for a busy window, so that nothing may depend on it: an answer for another version of the
  document is not used, and one that got its place while the document only seemed to be clean goes as soon as it is
  told to be dirty. An answer that is not used leaves the moved table where it is while `HEAD` is the same, since what the
  user reads must not go away while they type. At another `HEAD` it goes, for its commits may not be there any more.
- A table whose line count is not the document's is not shown, nor what was streamed of one: its lines are others.
  VS Code ends a line at a lone carriage return and git does not, so that every line below one had the commit of
  another. Nothing tells why the lines are empty, as for a file without a history.
- In UTF-16 with the low byte first git counts one line more after a final line break, unless `working-tree-encoding`
  has it convert the file. Both fit, since nothing here knows that attribute. So a single lone carriage return in a file
  without it stays unnoticed; git has to be asked for the attribute to tell the two apart.
- A document's blame, of its file or of its unsaved text, runs through the scheduler at
  its document's priority, which changes when editors are shown, hidden or activated. While it streams, the groups
  that arrived form a partial table: once the blame has run for `slowAfterMs` (250 ms)
  it is drawn from that every `progressRenderMs` (250 ms), and the item of the status bar shows a
  spinning icon (card `len-17`). Waiting asks nothing of the user, so no text speaks of it: the
  end of a line that has not arrived stays empty, the icon tells what it waits for in its
  tooltip and to a screen reader. A document with a complete earlier answer keeps showing it until the new
  answer settles; only a document without one shows the partial table. A document
  whose work piled up forgets its record and refreshes when shown again.
- The priorities of all documents change together, and only then is anything started or cancelled. One
  after the other, a document that is shown now would still count as hidden for a moment, be cut off,
  and stay empty, since nothing starts it while it stays in sight.
  Only unfinished work is asked about, and never every open document: a comparison of several files can have thousands
  of them, and the editors change with each file that is scrolled into sight.
- VS Code closes a document and opens it again when its language changes, and tells of no change of the
  editors. An opened document that is shown and has no record is therefore refreshed.
- An answer marked `pendingStore` schedules `blameWithMarks` as background work (card
  `bl-7`); its marked answer replaces the record's when the document still shows the
  same `HEAD`.
- Blame work is scheduled by priority: 0 is the active editor's document, 1 a
  visible document, 2 a hidden document, 3 background work: a recheck or a marks run,
  whatever document it is for. Background work is not hidden work: it does not count
  as piled up and no piled-up rule cancels it, or a visible document's marks run would
  cancel a hidden document's blame (card `bl-13`). The git runner's pool runs calls in arrival
  order, and a `HEAD` move refreshes every open document of the worktree, so without
  priorities the visible document waits behind hidden ones. Waiting work starts by
  priority, then by arrival order; work that already runs is never stopped because
  its priority dropped. At most `maxRunningBlames` (3) units run at once, and at most
  `maxBackgroundBlames` (2) of them are background work, so a document's blame never
  waits behind background work alone. The limits
  are policy values without measurement.
- A new request with the key of an earlier one replaces it: the earlier is cancelled
  (its signal aborts if it runs, its promise resolves `undefined`). Work whose
  promise rejects, or that was cancelled, frees its slot like finished work.
- Hidden work piles up in two cases, and each cancellation calls `onPiledUp(key)`
  once. Rule 1: when the unfinished work (running and waiting) of hidden documents
  exceeds `maxHiddenBlames` (2), the excess is cancelled, waiting work first, then
  the work hidden the longest. Rule 2: when a request of priority 0 or 1 has to wait
  because every slot is taken and some running work has priority 2, the running
  priority-2 work hidden the longest is cancelled and its slot goes to the waiting
  request. "Hidden the longest" is decided by a counter of when each key last became
  priority 2, not by a clock.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-blame-view-line-end-text — texts

- The cut summary and the text of the line end follow the contracts above; an uncommitted line with a time and without one.

### AC-blame-view-uncommitted — lines that no commit has

- With real git: the line end and the hover of a changed line, with the line before it, the picture that is known and the comparison with
  `HEAD`, also under another name; the time of now while there are unsaved edits, and never an older one after a save; the time is
  read with a refresh alone. All lines of a file that is not tracked or only staged, without a tool that needs a history. Nothing in an ignored
  file, one that is gone from the disk or one outside of a repository. The ordinary blame after the first commit of the file.
  Whole-file blame says of a new file what it says of any without a history.

### AC-blame-commit-place — where a commit opens

- At the line where the commit has it, under the path of then; at the file by its present path for another commit than that of
  the line.

### AC-blame-view-selector — selector

- What is shown over a whole file registers with `FILE_SELECTOR`, `{ scheme: 'file' }`, and the hover with `HOVER_SELECTOR`, which names
  each scheme; the real-window test shows no git run, decoration or hover on output, untitled documents and those of other extensions.

### AC-blame-view-sources — what a document shows

- The file, a file at a commit, the index or nothing, for each form of address, also for a broken query, a side of a conflict, a patch
  and an empty side.

### AC-blame-view-versions — documents that show a version of a file

- Two hundred of them in sight start nothing until one is entered, and then what one file costs. One of a commit is left alone by
  moves, references and rechecks, and blamed again when a shallow clone is deepened, also with no file of it open; one of the index is
  blamed again for all of these; one that is closed leaves nothing, also while it is read; a
  table with another number of lines is not shown; a partial clone fetches it at its commit.

### AC-blame-view-both-sides — both sides of a comparison

- With real git: a changed, an unchanged, a staged, a renamed and a new file, and a commit that is not `HEAD`, also when the file is
  gone. The hover answers before anybody was in the document. The item of the status bar follows the side the user is in, and
  what others are told of stays with the file. A line of the index that no commit has is compared with its own document.

### AC-blame-view-edits — edited documents

- Change events become line edits in their three shapes, CRLF counts as one line
  break, several changes apply bottom-up and in one line from its end, the text bytes follow the document's
  encoding, a change that writes most of the file anew leaves no table, a table fits a document by its lines, and neither the blame line count nor the moved table has the empty line
  after a final line break.

### AC-blame-view-status — status icons

- Every status has its icon, a status line is icon and text, no screen text has an
  emoji, an icon in a name stays text, the manifest shows the fetch command under the context key the status bar
  sets, the band of uncommitted lines has its own shape, and a line's group agrees
  with its commit.

### AC-blame-view-buttons — the item of the status bar and its list

- The item keeps its text through changes of whole-file blame and to a line of the same commit; the first icon
  changes only for a long wait and for what needs the user. The list goes to each feature, also without a file, marks
  whole-file blame that is on, turns it off again, and says why it cannot be had. What helps a file acts on the one
  the list was opened for, or on none when that was closed. The editor has the focus once the list is closed. The column of
  commits follows the setting in all editors, and the command changes that.

### AC-blame-view-status-text — what the item says, and when it changes

- It tells of the author in a room of 20 narrow letters, of which the mark of the user's own name takes its part, of the time and of the pull request that brought the
  commit, but at the end of a shallow clone, and to a screen reader the whole name and words for the icons. It stays while an arrow key is held and
  until the next text is known. The card is read for the line the cursor rests on alone, and is always that of the line the text is about; a text
  about another line than that of the cursor is gone after a second. The icon turns once and stops once while twenty files are opened in a row.

### AC-blame-view-links — what a link acts on

- The commit it was shown for, whatever became of the line: Open Commit, Copy Commit ID and Open
  Commit on GitHub act on that one, and the other commands only tell the user once the line has
  another. A line that is not committed, or without a repository on GitHub, is told of. A malformed link and one to a closed
  document never fall back to the cursor line, unlike a call without a link.
- The file at a commit is opened under its name and the short id, since VS Code names the tab of the present file alike.
- The commands that open, copy and review the pull request of a line say when a shallow clone ends at its commit, and act; those of a card act without a word.

### AC-blame-view-oldest-commit — a line that nothing is before

- Compare with Previous Change opens the first commit of a whole repository beside nothing, and tells of the end of a
  shallow clone, also when the clone was deepened since the table was made.

### AC-blame-view-unread — a document that could not be read before

- Each command that opens a file at a line has the cursor there, also when the file stood open unread and its
  content comes only now.

### AC-blame-view-line-end-late — names that come late

- They are drawn only while the line still has their commit, also when nothing but the text
  changed since.

### AC-blame-view-store — document store

- Closing a document stops its running blame, marks run, recheck and unsaved text
  blame; a newer change cancels a stale unsaved text blame; a recheck waits for a slot;
  a `HEAD` that any refresh read, settled or not, counts as a move; a reference change
  at the same `HEAD` keeps the running blame of a clean document; an unsaved text blame
  follows its editor's priority, and one cancelled as piled up runs again when its
  document is shown; a document that is shown is never cut off, in whatever order slow ones are shown; Enter at the end of a file waits for the typing pause.

### AC-blame-view-store-answers — the answer a document shows

- A table of the saved text is never drawn over edited text, whether the blame, the
  marks run, an edit the table cannot follow or an answer that comes before the document is told to be dirty brought
  them together, and also when that is told late; it is moved along what was typed since its blame began, unless it began with
  unsaved text or the file was written meanwhile; the moved table stays beside an answer that is not used, with the end that a shallow
  clone had, unless `HEAD` moved; the marked answer
  replaces the streamed one it belongs to; lines of a replaced blame are not mixed in; a table with another number of lines than the document is not shown.

### AC-blame-view-store-moved — open documents when git moved something

- With real git, after a stash and its way back, a commit that is written again, a reset, a merge that is given up, a new file that leaves the
  index, edits that are carried to another branch, another branch and a file from before, each document has the table that a new
  window would find, before VS Code reads a file again and after, also when a blame still ran that had read the file before; a fetch keeps the tables of the files that are saved as at `HEAD`, asks
  about the others alone, and draws what is in sight.

### AC-blame-view-store-overtaken — work that is overtaken or limited

- A moved `HEAD`, a changed `shallow` or grafts file and unsaved text restart the running
  blame; a refresh that a newer one or a close overtook starts nothing, and the blame it
  had started stops; marks runs and rechecks leave a slot free; a recheck runs at the
  `HEAD` shown now; the watch is made before `HEAD` is read; a blame that threw is waited
  for no longer, told to the log without its message, and does not block the next refresh; a fetch is told
  until it ends; a file without an answer is asked about again when it is shown again or the window gets the focus; a read that
  hangs before the blame is a wait that is told, and ends with the document.

### AC-blame-view-pulls — pull request lines

- A title that is the commit's is told once, in the hover and in a history, and the number leads to the page; every
  other title stays.

### AC-blame-view-watch-set — the watches

- One for each worktree, kept while the system refuses it, which is logged once; an end with the folder.

### AC-blame-view-pull-watch — which commits are looked up

- The commits that `commitsBeside` gives for the visible lines and that of the cursor line, once per document whatever its editors,
  after the delay; none of a hidden document; the commit of a
  hover, until its document is hidden; the other visible lines only for what is stored, and only with
  whole-file blame; changes of the references and of where the history ends, and repeated watches, reach
  the tracer.

### AC-blame-view-hover — the hover

- It answers on arrived lines while a blame streams, not on the others nor over unsaved edits,
  with actions that find the same line, and only at a line that shows blame, or over the column of commits, at a blank line too. It asks for the change
  of its own line, not on a boundary commit; it links an id only when its commit is here; it trusts
  the commands it links to; its author has a place for a picture unless the setting is off. It says where a shallow clone ends, for
  as long as the table of that clone is shown, and nothing of that at the first commit of a whole repository.

### AC-blame-view-hover-view — a hover that is shown again

- The view asked for is that of the next hover on its line, once. The command moves the cursor to where the line has its hover and
  shows the hover with the focus, and does nothing for a wrong argument or another document.

### AC-blame-view-hover-text — the texts of the hover

- No sign of a text means anything beside its links, in lines and in tooltips; which links a text
  has; the message without its title; the ids it names.

### AC-blame-view-hover-lines — the lines of a text

- Lines break and are cut between words, with wide letters counted double, and in a word that is
  wider than a line; a link that is partly shown keeps its address; long texts are read in time.

### AC-blame-view-hover-message — the title and the message

- How many lines a closed card has, the button that opens the rest and the one that closes it, one
  at most; a text longer than what is read; the longest card.

### AC-blame-view-hover-card — the rows of the hover

- The order of the rows; the author with and without a picture, with the number, and what gives way
  in a narrow row; the title and the message closed and open; which tools there are; the changed
  line with one side and two; texts of others inert in every row; the longest card; the card of an
  uncommitted line; what holds the width of a card.

### AC-blame-view-hover-picture — the picture of the author

- It is put into the row as it is given and in its size; the next hover has another one, and the card of the status bar has it once
  it is told of; the watch wants those of the cursor line and, with whole-file blame, of the visible lines; none has a place or is
  asked for while they are turned off.

### AC-blame-view-hover-layout — what gives way

- Each step of the order in which a card gives way to stay in its room; the size of the letters from
  the settings, those of a language too, and the width of a line.

### AC-blame-view-hover-pulls — the pull requests of the hover

- Every state and grade, with a title and without; what is cut and what is not, the button at the end of a row counted; the rows a closed
  card has and the button for the others; doubts and the number the history names.

### AC-blame-view-hover-circumstances — why the hover has no better answer

- Every circumstance with its host, setting or time; the sign-in that has no access, by the source of its token; the
  mark of a stored answer; where another lookup is offered; that a line at the end of a shallow clone can be older.

### AC-blame-view-hover-time — when the hover answers

- Without a message that is late, and not at all without the names; what came late is there the
  next time, without another read; what waits behind the end of the time is taken; a read that failed or
  threw is tried again; how many lines are kept, and that the reads of the others end.

### AC-blame-view-controller — event wiring

- VS Code's events reach the store: closing a document stops its work and its fetch, and
  a file brought to its saved text moves the table before the refresh answers, and an undo to it is one, which VS Code
  tells apart from the change; a save is refreshed once, although VS Code tells of it two or three times; the first letters take nothing away
  from the lines that nobody touched; a shown document that was
  closed and opened again is blamed again. A file that is shown again has its line end, also when the cursor
  is where it was, of which VS Code tells nothing.

### AC-blame-view-file-blame — whole-file blame

- Ages fall into the five bands at 7, 30, 90 and 365 days; the bands merge each band's lines over the whole file with
  uncommitted lines apart; scrolling passes nothing, but reads names again that could not be read.

### AC-blame-view-commit-column — the column of commits

- The age, the author and the title stand at the first line of each run of a commit, in their order and with one width at every line, and
  a rule above each change; a line that is not committed says so. It is in the visible ranges widened by the margin, merged and kept
  in the file, and passed again only when its end comes near, or the table, the text or a picture is another one. Names that come
  late draw nothing over those of a later place. Every line of the file has the same place, also the last one, which is
  passed once and again at once when lines come, go or change places, in each editor of the file, but not for a letter or a scroll. It
  leaves nothing behind once no editor has the column. An
  age is told anew after a minute. A line without a name or a blame has its place, also while a blame of
  unsaved text is on its way. Nobody is asked for a picture, there is no place for one when the user wants none, and none is
  higher than its line has room for. Titles have the room that the user wants, in every editor as soon as the setting changes, and nothing of
  another width is left; one that is cut keeps the number of a pull request at its end.

### AC-blame-view-heatmap-window — whole-file blame from file to file

- It stays on in a file that is opened later and goes off everywhere from there; it is in every editor in sight, also in both
  halves of a split. A file whose blame is known is drawn once and asks for nothing. The button stays while a slow file
  is read, and is missing in a file without a blame, where the list still turns it off. A comparison shows nothing but the
  text of its cursor line, and an editor that is told late to be one of its own is drawn then. The column of commits takes the place of
  that text; where the lines of a language wrap there is no column, as soon as the setting says so, and the button and the command say why
  and offer to turn word wrap off for that language. Without that press nothing changes. After it the column is there, unless the settings of the
  workspace wrap the lines again, which is said, or the setting could not be written.

### AC-blame-view-store-reloaded — a file that another program writes

- However often it is written it is blamed, the less often the longer that takes, and once more after the last write; a blame comes to
  its end also when the first answer came from the cache; a single write, a save, the text of a new `HEAD` and news of the references are blamed as soon as ever; the first letter that is typed is no write;
  nothing is left once the file is closed.

### AC-blame-view-bands — the look of the bands

- A band fills the height of its line and stands at the right of its column; the one of
  uncommitted lines has gaps. Each kind of theme has its own colors, the same in the margin and
  on the scroll bar, and the oldest one can be told from the background. Another kind of theme draws the shown bands
  again, and a theme of the same kind does not.

### AC-blame-view-recheck — recheck memory

- A recheck runs once per worktree, path, `HEAD` and options of the blame, and a `HEAD` that left and came
  back is rechecked again, also for a file that was closed meanwhile; so is a path whose
  worktree is in another mask era. The rechecks that were started are told, the last ones only.

### AC-blame-view-rules — rules

- The hover rule, the line-to-commit lookup, the status texts and the ignore file
  notes follow the contracts above.

### AC-blame-view-schedule — blame scheduling

- Work starts up to the limit and waits beyond it, by priority then arrival; running
  work keeps going when its priority drops; a repeated key and `cancel` resolve the
  earlier work `undefined`; both piled-up rules cancel the stated work and call
  `onPiledUp`, and rule 2 does not fire while all running work is visible; background
  work never counts or goes as piled up and leaves a slot for a document; a rejected unit frees its slot; `priorityOf` maps active, visible and hidden to 0,
  1 and 2.

## Last Updated

With every change to a text, a rule or a trigger above.
