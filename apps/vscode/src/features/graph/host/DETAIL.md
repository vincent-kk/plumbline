# graph/host — Contract

## Requirements

- `types/pageMessage.ts` is all that the page may say, and `types/hostMessage.ts` all that it is told.
  What the page holds between two messages is its own.
- The page names a commit by its row in a graph with a count, never by its id. One comparison then tells
  whether it is shown. The number that a piece gives a commit would not do: a parent has one before
  its row is there. Ids go to the page only.
- What an operation is about comes with the id that the page holds for the row. The two are compared, and a
  message in which they differ is refused as `stale-graph`; the id is used for nothing else. An undo names
  the commit of the rewrite that it takes back.
- Graphs, previews, runs and lists are numbered through the window, whatever repository they are of.
- A new graph begins with the piece whose first row is 0, and gets the next count. A message about an older
  one is refused as `stale-graph`, since the same row can be another commit by now. The page goes on
  showing the old graph until `place` tells where the new one begins to be shown, and can have the user
  pick the same commit there.
- A reference is named by its whole name, a remote by its name, and a pull request by its place in a list; all of them have to be among
  what was told last. A file is named by its path, and by its place where two read the same: a list with other places can be on its
  way to the page when it is pressed, and another file than the one that the user saw would open.
- A message carries the token of the opened view. It keeps a page that VS Code restored from being read
  as one of another repository. It is no secret from the page and protects from nothing that runs there.
- There are two answers to a wrong message. One that cannot be read, that is over a limit or has another
  token is dropped without a word. One that is about something not shown is `refused` with a reason. In
  either case nothing is done and git is not asked.
- An operation needs the number of its preview, which is told with the facts and can be used once. The
  steps and the end of a run carry that number and what the operation was asked with, so that no answer is
  taken for that of another one, also after the page was made anew.
- A choice that forces something, or deletes on a remote, where the facts give no cause for it is refused as `wrong-choice`:
  the page is wrong then, and nobody was asked about it.
- A run belongs to its repository and not to the page. It goes on when the page is closed, since a change that
  is left halfway is worse than one that nobody watches, and its end is told once to the next page.
- A window that closes waits for a run, but VS Code gives it five seconds. The call that git is at then goes on to
  its end, but for one that talks to a remote; no later call of the run follows. The next page tells what git is in the middle of then.
- A preview names the files of the repository whose text in an editor is not saved, since git sees only what is on the
  disk and the page knows no editor. The host saves nothing: whether the text belongs to it is for the user to say.
- The page asks the user before an operation.
- `Commit Details` of the side bar draws the message, the author and the pull requests of a commit here too. So
  the page gets a piece of HTML for them, made by the gates of `safe-text`, and names the acts of its buttons.
- A page that is hidden is told nothing of the graph; that is kept until it is seen. What it began goes on all the same, so
  that a push which fails is told of while the user reads a file. That needs a page that keeps its state and was seen
  once. An end that no such page hears is kept with the rest, and goes to the next page when this one never is seen.
- A page that VS Code brings back with its window names the repository that it showed by a `key` that it was told.
  That is a hash, so that no path goes to the page, and it is only compared with the repositories of the window.
- Another view can name a commit with its worktree, which the page goes to. It is remembered until the page can hear, so
  a tab that is opened for it begins with its repository and there, and not with the one that VS Code brought back.
  - The page finds the row by itself, by the id that it is told, so it goes there as soon as the piece with it is here. The
    host knows when no piece will bring it any more, and tells why: the filters hide it, no branch and no tag has it, this
    clone lacks it, or git could not tell. Filters are cleared by a press alone, since they are kept for the repository.
  - A graph whose last read failed is read again first, or each press would be answered with that old failure.
  - Before it says so of a commit that a branch has, the references are read once more: the commit can be newer than the
    graph, as when it was made a moment ago.
  - `unfilter` keeps the order, the stashes and the number of days, which hide no such commit. It is of the last commit
    alone, and that of another note is refused as `overtaken`: its commit is still there.
  - When the window has its repository no more, the page is told so and keeps the graph that it shows, with what is picked
    and open there.
- All branches are told apart from the references that the graph names (`branches`), so that the page can let the user choose among
  them without a question. They come with the read of the references, and again only when one of them came, moved or went, also one
  that the choice hides: a choice changes none of them, and there can be thousands. Two branches at one commit are told as
  two; what belongs together is the page's to say, by the rule of its labels.
- Another graph is shown with its first rows unless something holds the screen in its place, as the page has it: the open commit in
  sight, or below the top the first commit in sight that the next graph has. Shown only once it was read to its end, the graph
  that follows a choice of branches came a third of a second late in 52,000 commits, and half a second late beside other calls of git.
  - Whether a commit in sight comes again is told by the lines of the graph on the screen, without a call of git. That graph cannot tell
    when it lacks a commit at which the next one begins, or lacks parents on the way: it follows first parents only and the next one does
    not, or a shallow clone was cut there and can have older commits by now. Then the page waits for the first commit in sight.
  - The page waits for as many rows below that commit as were in sight, and some more (`POLICY.rowsBelowSight`). A browser does not scroll
    beyond the last row, so the commit would stand lower, and nothing brings it back once more rows came. The others are for a short
    scroll, which the page does not tell, and for the details of a commit that the graph lacks: they close, and more rows are in sight.
  - The page does not say that it closed a commit. One that was open last counts as open while it is in sight; at worst the page waits for it.
- A page without a repository looks for one again when it is seen again and when the user has it read again: one can
  be opened at any time.
- Filters are kept for each repository, the shown columns and their widths once for the user: they are a habit of reading
  and no trait of a repository. A width that nobody chose is missing, so that the first one stays the page's to say.
- Whether files are shown as a tree or as a list is a setting that other views have too. The page asks for a change, and is
  told of every change wherever it was made.
- What the page says of an operation that ended is shown by VS Code: what went well in the status bar for some seconds,
  and the rest at the lower right of its window. There it is seen whatever the user looks at by then, and no row of the
  graph moves. The page writes the words. The host breaks up what VS
  Code would make a link of, since a name or git can say anything.
- A button of it copies at once, also when the page is gone. Any other goes back to the page, which is brought into
  sight for it. When that graph was closed by then, or shows another repository, the button says so and does nothing: a
  graph that was opened since is another one. The note holds nothing of a closed graph meanwhile:
  it can stay for hours, and each graph takes megabytes.
- All of what went well, and what git said, is written to the log as soon as it is shown, a failure as an error, so that it is found after the
  note was put away and by somebody who only keeps errors. A button beside the note shows the log.
- Copying from the page itself is done by the page, since what it copies can come from an answer and be no row.
- The host keeps the pieces of the graph and the bytes of the ids, about four megabytes for a hundred thousand
  commits, and the texts that the page was told. A page that VS Code made anew gets them again without a call of git,
  but for the texts while another graph is being read: once that is placed the texts are of a graph that the page never had,
  and are read again.
- Texts are read before the page comes to their rows. Asked for once they are on the screen, they come some frames later,
  and a list that is scrolled without a rest shows a quarter of its rows without a title. So those of the first 10,000 rows
  are read as soon as all rows are there. All of a large repository would keep a processor busy for seconds, mostly for
  rows that nobody looks at; the contract of `graph/data` has the times. Further down 5,000 are read at once when the page is
  5,000 rows before the end of what is known, in the way of the scroll: git has them before a hand scrolls so far.
- A text counts as told only when the page shows its graph at that moment. The page lets go of a graph as soon as the next
  one is placed, long before that is whole, and takes nothing for it any more. Noted as told all the same, such texts would
  be missing for good, since what is noted goes over to the next graph and is not read again.
- A page that was made anew is opened with the first piece that it gets. The pieces down to `HEAD` are joined for it, or it
  would open at the top. It does so when it is made anew while another graph is read whose rows have not come to `HEAD` yet.
- After a jump, as with the bar at the side, the rows on the screen are asked for alone, and the block there behind them.
- A watch ends with the git folder. The next read that works, for a page that is seen again or refreshed or a user who
  comes back, begins another one, and reads the references once more for what nobody heard of meanwhile.
- When the user comes back to the window, or saved a file, the watch also compares the files that it follows: a change
  that another program made is not always told.
- No watch tells of a file that was changed and not staged. What is not committed is counted at once when the page is seen,
  when the watch tells of anything, the index among it, after a file was saved in VS Code, and when the user comes back to its
  window; then not for five times as long as that took, and at least half a second; and always once at the end.
  A small repository is followed closely that way, and a large one is not kept busy. A file that is changed
  in a terminal of VS Code while the page is seen is told late; the user can have all read again.
- However a fetch, a pull or a push ends, the page is told afterwards how the branch stands: whoever pressed looks at the dots
  for it. A run that did something is heard of by the watch. One that was refused before its first step is not, nor is a
  preview that was refused, so the references are read once more for these.
- No distance is told either while the end of a shallow clone can make it wrong, since git counts what it cannot see as missing. It is counted
  again when the clone is deepened, which moves no reference.
- What a pull or a fetch found out of a branch that its remote has no more is remembered for the repository while the window
  is open, by its whole name and the commit where that leads. As long as the present branch follows it, no distance is told but
  its name (`goneUpstream`), since the commits that count as new cannot be pulled. It is forgotten once the name leads
  elsewhere, or a later pull or fetch gets the branch, a push brings it back, or its name is removed here, by itself or along with the local branch. Nothing is written to a disk: a later fetch finds it again.
  - A page can have the name of such a branch removed, and of no other: the finding alone allows it.
- `Refresh` reads the repository and asks no remote.
- When git fails while a graph is read again, the page keeps the whole graph of before, or gets it back when
  it went on to the new one: the first rows of now would take the place of all others. It is read again when
  the page is seen again.
- GitHub is asked about no row that is only in sight: a scroll would ask about thousands. It is asked about a commit whose details are
  open, and about the one whose menu is open (`follow-pull`), unless it has answered or the user wants to press for it.
- What a menu is told follows the rule of the code lenses (`knownPullOf`): a number with a page counts as known, also one that only
  the local history names, and GitHub is asked about that all the same. While the user wants to press for it, a menu offers to look up whatever could not be told
  before, and says why only after its own press: nothing else would ask again. One that was closed without a merge brought no commit, so it is none.
- The pages of all numbers that were told of the last menu are remembered until the next one. The page closes a menu before it says what
  was pressed in it, and another number can be known by then.
- The pull requests come from the tracer of the lenses itself, not from a second one, so that no commit is
  asked about twice and the requests to a server are counted together.
- A search reads all texts that are not known yet. They are kept when the search
  ends, since the next one often follows, and dropped when the page is hidden.
- A search looks into the titles and not into the rest of a message: the rest of 94,000 commits would take
  seconds and many times the memory. The expression of a user can run for ever, so it is ended after a tenth of
  a second by the engine of the script itself; a text to the letter cannot, and is not.
- `LIMITS` go to the page with `opened`, so that it can tell the user before a text is too long.

## API Contracts

- `index.ts` gives the tab, the messages and the types in them.
- There is one page in a window. `createGraphHost` lives as long as the window, so that an operation and its
  answer outlive the page.
- VS Code keeps the page of a hidden tab, at the price of its memory: a question that waits for an answer and
  what is picked are on the page alone.
- A command for a terminal is written into it and not started. One with a control character is not given at all,
  since a line feed in a name would start it. `cmd` gets only what it reads without quotes: it has none that keep a branch with the name
  `a&b` from being a command, and anybody who may push can name one so. The terminal is told to look for `git` on the search path alone:
  `cmd` would start a `git.bat` of the repository before it.
- A page says `visible` after every `place`: what it has on the screen is known from nothing else.

## Boundary Exemptions

### `apps/vscode/src/features/graph/host/lib/search/patternOf.ts` — the pattern of a search

- **Consumers**: `apps/vscode/src/features/graph/view/lib/page/**`
- **Direct import**: `allowed`
- **Reason**: The page paints the letters that the host found, so both need the same pattern. The entry point leads to
  code that starts git, which a bundle for a browser cannot hold.

### `apps/vscode/src/features/graph/host/lib/session/unfiltered.ts` — what is left when all that hides a commit is taken away

- **Consumers**: `apps/vscode/src/features/graph/view/lib/page/**`
- **Direct import**: `allowed`
- **Reason**: The page shows what the host will answer to `unfilter` at once, so that the next press goes on from it. Both need
  the same rule, and the entry point cannot be in a bundle for a browser.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-graph-host-messages — reading what the page says

- Every kind and every operation, with all they can have and with the least; nothing else travels along.
  A field that is missing, of another kind, over its limit or no known word refuses the whole message,
  and so does a name that every object has.

### AC-graph-host-rows — which rows the page knows

- A row and a commit lead to each other in every piece and by ids of either length; one that was only
  named as a parent, or was not told, is not there. The commits that can be moved end at the first merge
  and where a shallow clone was cut.

### AC-graph-host-places — what stays while a graph is read again

- Where nobody can tell which commits come again, the page shows the graph before until the first one on the screen was told again
  or the graph was read to its end; of graphs that overtake each other only the last is placed. The selected commits
  and those that can be moved are told again only when they are others. The whole graph of before is there when git
  fails. A page made anew gets all of it.

### AC-graph-host-next — the graph that comes after a choice

- At the top it is shown with its first rows; further down with the piece that has the first commit in sight that comes again, and with the
  first rows when none does; an open commit in sight is waited for before these. The last choice alone counts. In made-up histories too.

### AC-graph-host-reading — when the graph is read

- Nothing while the page is hidden, and once for all that changed when it is seen again; once for each
  change of the watch, and not for one that is none. The names come before the rows and wait for nothing.
  Of quick choices only the last is read to its end. A page made anew gets everything without a call of
  git, a failed read is told and done again when the user comes back, and nothing is left when it is over. A repository that is back after its git folder was
  gone is followed again. A git that is missing or too old is asked for nothing and told as that. The distance is counted again when a shallow clone is deepened.

### AC-graph-host-branches — all branches to choose from

- Local and remote ones with their commits, what they follow and which other worktree has them, whatever is chosen or hidden; again when one comes, moves or goes and not
  for a choice; none is the present one while `HEAD` is on a commit; all of it to a page made anew, without a call of git.

### AC-graph-host-work — how often what is not committed is counted

- At once at first, then after a rest that fits what the last count took, with one at the end; never twice at
  a time, and not after it was given up.

### AC-graph-host-texts — what the rows say

- The rows on the screen and some before and after them, cut at their limits; while the page is scrolled
  only the last rows are read, one read at a time; none beyond the graph.

### AC-graph-host-ahead — the texts that are read before they are seen

- Those of the first rows, and a block further down or up before the page comes there, in small messages; the place of a jump
  first; none again for a commit of the graph before, which is not held; none while the page is hidden; all that is known to a page made anew;
  no endless question for a text that git leaves out; the rest for a search, once.

### AC-graph-host-heard — the titles that the page has

- With the model of the page: a title in every row at the end, also when another graph was placed while the texts were
  read, and when the page was made anew meanwhile; `HEAD` in the first rows of a
  new page, but for one that is made anew while another graph is read; the titles at the top as soon as all rows are there.

### AC-graph-host-pulls — the pull request of the commit whose menu is open

- What is known at once, and again only when that is something else; of the last menu alone, and nothing once it is closed; the page of each
  number that was told; what every trace comes to, with and without a question to GitHub that nobody pressed for.

### AC-graph-host-asked — what an operation is asked with

- Every operation with what the page names becomes names and ids that it was told. A row with another id, or
  of another graph, is `stale-graph`; a row, reference or remote that was not told is `not-shown`. A switch alone takes a branch that the filters hide.

### AC-graph-host-runs — an operation from the question to its end

- In a real repository: no other commit than the one the page holds, no other rewrite taken back than the
  one it was told of, and nothing forced that the facts do not
  tell of. Only the last preview runs, once. The end is told whole to the next page when the one before
  was closed.

### AC-graph-host-remote-work — a press that talks to a remote

- In a real repository with a remote: how the branch stands is told again after a fetch, a pull and a push that were refused, failed, need a
  terminal or were overtaken. No distance to a branch that a pull or a fetch found gone, also for a page made anew, until its name
  leads elsewhere, the remote has it again or a push brought it back, or the name was removed. Its name is removed by its own press alone, also while remote branches are
  hidden.

### AC-graph-host-unsaved — text that is not saved in an editor

- The files of this repository only, by their paths in it, also when it was opened through a link.

### AC-graph-host-about — what can be asked for about a run

- A cancel while it talks to a remote; a stop by force only of the step that it names; a terminal with the command
  in the words of the shell, also for a lock that a stop left.

### AC-graph-host-details — what the page has open

- A commit with the piece of `Commit Details`, whose files follow when they take longer or cannot be read; two commits
  compared from the older one; one thing at a time. A file only of what is open, by its path when its place is another one now, and an
  act only on the commit that is. Nothing is followed while the page is hidden.

### AC-graph-host-search — what is looked for

- Rows by title, author, the names of branches and tags, and the beginning of an id of four letters or more,
  from the top; a text to the letter, or a pattern for one line, which is given up when it does not end. The
  texts are read once, also for a search after the last one ended, and are forgotten while the page is hidden. Found again in another graph and by other names.

### AC-graph-host-opening — a page and the repository that it shows

- The first repository once the page can hear, the same one again for a page that was made anew, without a call of
  git, or another one. Nothing with an old token is heard, and nothing about the repository before is told. While it
  is hidden nothing is read or followed, and it is told afterwards what it missed. Closed, it leaves nothing but
  the answer of an operation.

### AC-graph-host-view — the tab and what VS Code does for it

- One tab in the window, to which another opening goes. A tab that VS Code brings back goes when one
  is there already, which can hold a question or an outcome. The page loads its own script and the fonts of the icons and nothing else; an image is shown only when it is embedded.
- A command is written into a terminal without being started.

### AC-graph-host-notes — what VS Code shows of what ended

- Each tone in its own kind, what went well in the status bar and whole in the log; no link in a foreign text; the words of git that are too many for it behind a button; what
  each button does, also when that graph is closed by then; nothing of the graph is held until then; what is written to
  the log, and as what.

### AC-graph-host-repositories — which repository a page shows

- One that comes later, one that is gone, and the one that it showed before the window was closed; the list again when
  all is read again, without a change of what is shown. Why git could not tell of one is told, and it is looked for again
  when the user comes back.

### AC-graph-host-seeking — a commit that another view named

- Its repository is opened first, once for two in a row, and not after the user chose another one; the last one counts. A
  page made anew hears of it again until its row was told. One that is newer than the graph is found. Each reason why
  it is not there, each choice that can hide it, and a press that clears these and nothing else. Git is asked nothing for it
  while the page is hidden.

### AC-graph-host-answers — what is done for each message

- Each kind once, with what git or VS Code is made to do for it; rows of another graph or none are refused
  without a call of git.

### AC-graph-host-choices — what the user chose

- Filters for each of the last fifty repositories, columns for all; whatever else is stored counts for nothing, as a column that is
  no more; the others beside it are kept.

### AC-graph-host-shared — one tracer for the lenses and the graph

- What one of them asked for the other shows without a request.

## Last Updated

With every change to a message or to what the host does for one.
