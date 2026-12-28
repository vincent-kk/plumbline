# graph/view — Contract

## Requirements

The cards `gv-3` to `gv-17`.

## API Contracts

- Each lane waits for one commit. A commit takes the leftmost lane that waits for it, and the
  other lanes that wait for it end there. Its first parent goes on in its lane; each other parent
  goes to a lane that waits for it already, else to the leftmost free one.
- Segments are told in the gap above a row. The lines below a row go where the next row says, so
  the last row of a piece could not tell them.
- Segments are found only for the rows that are asked for, from the lanes that are remembered
  after every `REMEMBERED_ROWS` rows. Each line that passes a row has one there: a real repository
  of 94,000 commits in the order of the authors' times has 787 lines beside each other at the
  median, and 67 million segments.
- A branch line has a number of its own from the row where it begins. Its color is chosen there once,
  unlike those of the lines beside it at that row, and never changes: a color that followed the
  neighbours further down would change in the middle of a line.
- The row of the uncommitted changes is no commit of the data. It stands above the first one and leads
  to `HEAD`, whose number is known only once a piece names it, so a number that no commit has stands for
  `HEAD` until then and afterwards.
- The date, the author and the commit stand at the right edge, and the titles take all the room that they
  leave: names of branches stand before a title, and with a width of its own the column would cut both beside empty room.
- No row tells of a pull request. GitHub would be asked about each row that comes into sight, the answers come late, and those of one
  branch are the same number many times. The details of a commit tell of its own, and its menu opens the page.
- The title of a row is the one of git, also that of a merge, which GitHub writes without a word of what it brought: another one
  would come late and change under the eyes, and would not be what a search looks into.
- A column is made wider by the edge at its left, which takes room of the titles, down to `LEAST_TITLE_WIDTH`. A light line
  in the head shows each edge that can be moved, and no other. A window that is too narrow shows less of the titles and
  keeps the width that the user chose for a wider one.
- A row that is too narrow for all shortens its title first, but not below 240 pixels or two fifths of the column, and
  then the names of its references, though not that of the present branch: a title is read in the details too, while a branch whose name is cut is taken for another one.
- Every mark of a commit is as wide, eight pixels: a dot that is filled looks larger than a ring of its size, so one that
  is larger too makes the lines beside it look crowded.
- `HEAD` is the only ring, so that it is found among many dots, and two pixels wider, or its hole could
  hardly be seen. What is not committed is a gray dot with a dashed gray line to `HEAD`: it is on no branch yet, and a ring
  of this size falls apart in dashes. A merge is a dot like others: the lines that
  meet in it tell of it, and its title is dimmed.
- A date has its year in every row. A year that stands only at older ones has to be looked for, and the hour is missing
  there.
- A row is two pixels higher than one in the lists of VS Code, since the names of references have a border of their own and
  would nearly touch each other.
- The names of the columns leave room for the scroll bar as the list below them does, and not a number of pixels: some
  systems draw it over the rows and others beside them.
- A row is drawn from one element that is used again for another row, and a formatter of dates is made
  once. A fast scroll through 94,000 rows else leaves enough behind for a pause of several frames every
  two seconds. The elements are therefore not in the order of the rows, and each tells its place.
- `lib/page` has a `tsconfig.json` of its own with the types of a browser, and the one of the root leaves
  it out: code that runs elsewhere must not compile with a name of the browser.
- A color of the theme that a thin line could not be told from the background in is moved toward the color
  of the texts until its contrast is 3; themes choose these colors for the areas of charts.

- The rows of the page count the row of the changes, those of the host do not. `createLoadedGraph`
  is the one place that knows the difference; a row is turned into one of the host just before it
  is said.
- What a commit tells is told in two parts, since the files of a large one take git seconds. Until they come the
  place of the files is empty, and it says that they could not be read only once the host says so. Another
  list can come for the same commit, so a menu finds its file again by the path.
- A graph is opened at `HEAD`, unless another view named a commit: then that is picked and open, a third below the upper
  edge as `HEAD` would be, or higher where its details would not fit, and the list has the focus. The reader came for this
  one commit, and may have pressed for the one that is open already, which is put there again.
  - A line over the names of the columns says that it is looked for while the rows still come. The wheel, a press in the
    list, a key also in the box of the search, or going to another row gives it up: nobody is taken away from where they
    went meanwhile. The event of a scroll would not tell this, since the page scrolls by itself too.
  - An open search goes to the first row that it finds, but not once a commit was named: its answer can come later, as when
    the words are looked for again in the repository that was opened for the commit.
  - When the graph does not have it, a note says why, and offers to clear the filters where these hide it.
- What was read of a commit is kept by its id, so that a graph that was read anew shows it at once.
  What the user picked and opened is found again by its id too.
- A new graph is placed out of sight and shown with `place`; until then the old one stays.
- The page holds commits by their ids. The row is looked up in the graph of the moment when a message is
  sent, and goes with the id, which the host compares: a graph that was read again has other commits in
  the same rows. A commit that is gone is said to be gone, and nothing is sent.
- A commit is named by its title beside its id wherever the page speaks of one: an id alone tells nobody
  that it is the wrong one.
- How an operation ended is told by VS Code, and only when there is something to know: an id by which something is found
  again, a failure, git's own words. The rest is seen in the graph, and a line that came and went would move the rows under
  the pointer. A screen reader is told of every end, since it sees no graph.
  - What went well is one line of the status bar for eight seconds, `Deleted “x” (was fefb7fb)`. A note at the lower right
    would stay until it is put away, and three branches that are deleted would leave three of them. All of it stays in the
    log, with each id whole.
  - A note is for what stopped or failed, and for what went well and still needs the user: a push that wrote over commits, a
    merge that made no commit, an abort of which git says that it did not go back, a stash that is gone in the place of
    another one, a push that was cancelled and can have arrived, a pull from a branch that the remote has no more. The button
    beside the last one names the branch whose name it removes here, since the note can stay for hours.
  - `Undo` is in the bar alone: a note can stay when another rewrite has come after its own.
- `Fetch`, `Pull` and `Push` show in their own icons that they run and that it is done, also when a menu began it: a push
  can change nothing in the graph, and somebody who pressed looks there. None of them has a word when it went well, unless a
  push wrote over commits, whose id nothing else keeps.
  - A pull from a branch that is gone gets no check: it brought nothing.
  - Once a branch is known to be gone on its remote, neither `Pull` nor `Push` has a dot, and the title of `Pull` says why. A
    fetch that finds it out says no more than that, since it did what it was pressed for.
- `Refresh` turns its own icon, which is an arrow in a circle, from the press until all is read, and round once at least: a small
  graph is read in less than a blink, and a press without a sign is taken for one that did nothing. A check follows as
  for the others, and none when git failed. It stays still while the graph is read by itself.
- What runs lies over the names of the columns, where no row moves for it. It comes after a second, since most operations have
  ended by then and it would only blink; `Cancel` is of use for the others.
- A note has room for a few lines. All of it goes to the log as well, so none of the words of git is cut, and the button
  that shows it keeps VS Code from folding the note to one line. The words of git are in the log alone when the text says
  the same better, as for a branch that changed on its remote.
- `Fetch`, `Pull` and `Push` have their words beside their icons when the bar has room for them. One of them changes
  nothing of the user's and another one does, so they must not be told apart by a small arrow alone. A dot on the icon
  tells that there are commits to bring or to send, and the title how many: a number on the icon hides the arrow, and
  beside it the buttons would move or keep room for nothing. The dot has the color of the product, since it says that
  something is new and counts nothing. `Fetch` has the icon it has in the
  side bar.
- An icon has its width before its font has come. By the letters of another font it is narrower, and the seven at the right
  end of the bar would move its buttons by 31 pixels just after the graph was opened.
- What the bar has is always in the same place, since the pointer may be on its way there when an operation ends. What
  cannot be done is dimmed and not hidden, and its title says why.
- The branches to show are chosen in a list below their button, which is made here: the window of VS Code for several choices has a box in each
  line, cannot let go of all with one press, and has the branch that is checked out anywhere among the others.
  - Its first line is `All branches`. It has the mark while nothing is chosen, and a press on it lets go of all the others. The branch that is
    checked out comes next, whether it is chosen or not. Only a line that is chosen has a mark.
  - A press is told to the host at once, and the list stays open. It closes by `Escape`, by its button and by a press elsewhere.
  - What is chosen stands on top when the list opens. While it is open no line changes its place by a press, and one that is let go of
    goes back to its own place only at the next opening: the pointer is on its way to the next one. A line that comes or goes leaves the
    one under the pointer where it is, or the nearest to it when that one goes, and does neither during a press.
  - A local branch and those of the remotes that are one with it in the names of the graph are one line (`joinRemotes`), and one of the number
    on the button. Each branch is in one line only, although the names of the graph tell of a remote one at every local branch that
    is one with it: after `git switch -c topic origin/main` both `topic` and `main` are. It stands with the one of its name, else with the first that
    follows it. A press chooses all of them, so that the graph shows the difference as soon as they part. They are two lines
    then. A line of which only one branch is chosen has the mark, and a press lets go of that one.
  - All branches are in it, whatever the filters hide, since a branch that is chosen is shown all the same. A chosen one that is gone is in neither
    the list nor the number. Its name is let go of by the next press, also by one in the menu of the view; until then it is chosen again as soon as it is back.
  - The focus stays in the field, where every word that is typed has to be in the name, also in that on the remote. `All branches` is not
    among what was found.
  - The list keeps no choice of its own and draws that of the page, so that it can be closed and opened again before the host has answered.
  - `Enter` takes the first that was found, also after that one went away by itself. A key that is held presses once.
  - Until the branches are known the button is dimmed and says why.
- What the user chooses of the filters and the form is shown at the press, and the next press goes on from it. The host says which request its
  `form` answers, and the page passes over the answer to an older one: else two quick presses would undo each other. The number tells that, and
  not what was chosen, since a press can choose what an older one did. An answer that never came is made up for by the next one. When the host
  refuses the last request, the page shows again what the host has.
- The search is a box over the upper right of the list, where an editor has its own, and it is open only while somebody
  looks for something: the bar keeps its room for what is used all the time. What it says of the rows has a width of its
  own, so that its buttons do not move with it.
  - `Escape` and its button close it, take the marks away and give the focus to the list. Its words stay for the next time.
  - It lies over the first rows. A row that somebody goes to is scrolled out from behind it, and when that is one of the
    first of all, which nothing can scroll, the whole list moves down until the box is closed.
- The message of a squash is shown from its title on, which is what is changed first.
- The name of a reference has the color of the line of its commit, so that the line of a branch is found from its name.
  That of the present branch is filled with the color, in high contrast too, which sets it apart also where the buttons of
  a theme are gray. Its letters have the theme's color for the ground or for texts, whichever can be read, or else black
  or white. Of the others only the ground and the border have the color: a letter in it could not be read in every theme,
  and in high contrast the border alone has it.
- One button at most is filled, the one that is recommended. The border of the others is the theme's own for them: with
  that of the filled one, `Cancel` would stand out as much as what it cancels.
- What takes away, disables or makes anew something that can have the focus does it by `keepFocus`. A focus that
  falls to the whole page hears no key, and a screen reader begins from the top again.
- While picked branches are shown, what hides branches and stashes is dimmed and says why: the host shows the picked ones
  whatever is hidden, so that a press would change nothing that is seen. Branches that were picked and are gone do not count.
- Only the operation started last waits for an answer: the host takes no other preview, and two
  questions about different things would lie over each other.
- A question that is open when the graph shows another repository, as after `Show in Graph` in another view, goes with the old
  one: what it asks is about that. A text that was written in it is offered to be copied, since nothing else holds it.
- While another way of a question is read, all of the question is held but `Cancel` and `Escape`: what is written or pressed then would
  be about the way that is left, and git can be slow. It is held by `aria-disabled` and not disabled, or the keys would lose the way that
  they are on, and it is dimmed only after a moment, since most answers come at once.
  - When nothing comes of the other way, the question goes on in the way that it speaks of, with the reason and with what was written: a
    way that is chosen beside the words of another one would have the user agree to what they did not read.
  - The host keeps only the last preview, so the facts are read again when the user agrees after that.
- A text or a way that was changed in a question needs other facts, so they are read again. They are
  run without another question only when they say what the user agreed to.
- A button of the bar does what it says and asks only when there is something to choose; the same in a menu always asks, since the
  choices are there. Only `Switch…` on the remote branch of the one that is checked out pulls as the bar does: there is nothing to
  switch to, and the pull is what is left of the wish. Who began it is told by the place of the press (`isFromBar`), and not by the name of the operation.
  - `Push` asks when git by itself would not go to that place, when the branch is new there or gone, and when the remote has commits
    that it lacks. That a branch is gone is told with the preview (`isGoneThere`): its name here is still there, so the facts look as if the
    remote had it.
  - `Pull` asks when both sides have commits and no setting says how they are joined. When only its fetch finds that out, it is refused as
    `way-not-chosen`, and the page asks then, by the facts of after the fetch, unless the user does something else by now or the page was made
    anew meanwhile.
  - While one runs its button does nothing. Its icon turns, and a refusal beside it would say no more.
- A switch to a branch of a remote goes to the local branch of its name when there is one (`goToRemote`): that name is taken, so a new
  branch cannot have it, and names that stand apart in the graph have mostly parted, which a pull mends.
  - A local branch that only follows the remote one does not count. `topic` that was made from `origin/main` follows that too, and a
    press on `origin/main` would lead to it.
  - The local one is looked for among `branches`, not among the names in the graph: the filters can hide it, and the user would hear
    that the name is taken by a branch that is not in sight.
  - One that follows the remote one is asked about once, with the pull chosen. One that is checked out is pulled as by the button of the bar.
  - Of one that does not follow it nobody knows what a pull should bring, so none is offered. The question gives the choice between it
    and another name. One that is checked out here, or in another worktree, where git refuses the switch, leaves only another
    name. The first question says why: heard after the press, it would be one press too late.
- The pull after a switch is a pull of the bar in all it asks and says. It is begun when the switch is told as done, also when a hook
  failed after it, since the user agreed to it and is on the branch. After a refusal or a failure it would pull into another branch.
  - The page begins it, and git knows no operation for both. Closing the tab, opening another repository or a page that VS Code makes
    anew before the switch has ended leaves the pull out, and nothing tells of it.
  - It is meant for one branch, as is the pull that a press on the name of a remote branch begins, while `Pull` of the bar takes the one
    that is checked out. When another one is by then, as after a switch in a terminal that the page has not heard of, nothing is
    pulled and that is told: the other one would get commits that nobody asked for.
  - When the user has begun something else by then, it is left out and that is told: its preview would take the place of the
    other one, whose question could not be agreed to any more.
  - Files that the question before the switch told as not saved neither have the pull ask nor are told again where it asks. Every other
    second question tells them again.
- A branch is deleted on its remote together with the local one only when the host tells that it may be: a
  branch follows the one it was made from until it is pushed, which is the work of others. The question names the
  remote branch, and says why it stays when it does.
- Text that is not saved in an editor is told before an operation that changes files, and an operation that is else done
  without a question asks one then: git does not see that text, and saved afterwards it takes the place of what the
  operation wrote. It is told for any such file of the repository, since which files git will touch is only known to git.
- An operation that makes a name asks for it first and for nothing else afterwards. A name that git refuses is asked for again in
  the same place, with the reason.
- Whatever an answer holds that the user may need is told: which files are in
  conflict, every id by which something is found again, the reason, and what git said. An id that is
  left out is lost, since nothing else on the page leads to it.
- The results of other words go after `FOUND_STALE_MS` (150 ms), since most answers come before that and the number
  would blink at every letter. The words stay in the field for another repository and are looked for there.
- What a search found is painted in the letters themselves, with the colors of the editor's own find. A mark beside the
  row alone leaves open whether its title, its author, its id or a branch was meant.
- The letters are painted by ranges and not by elements, so that no cell of a row is made anew at a search.
- The first search in a large repository reads the titles that are not known yet, and only then an icon turns in the box; later ones end before it could. A pattern that takes too long is told from one that finds nothing.
- A text claims only what its answer proves. That nothing was changed is not said of an operation that may have
  fetched before, and what a fetch can leave unknown is not promised of one: the user would do it again in vain.
- A refusal says what to do next wherever the user can do something about it, since the button did nothing and does not
  tell why.
- The host drops a text that is longer than its limit without a word. A question therefore says so below its field and dims
  its button, and cuts nothing: a field shows only a part of a long name, so a branch would get a cut one unnoticed. The
  field of the search takes no more than its limit, since a search changes nothing.
- Why a press did nothing is told as a note too. The host tells of references and counts at any moment, and none of that
  may take a reason away before it was read.
- A refusal is told only for what the user pressed. The page also says by itself which rows are in
  sight, and those of a graph that was just replaced are refused every time.

- The row whose commit is opened stays where it is on the screen, although the details of another one above it
  close, so that it does not run away from the pointer. It gives way only as far as its own details
  need to be in sight, and at the ends of the graph, where there is nothing left to scroll.
- When the graph is read again, the row that is open and in sight stays where it is, also at the top: somebody
  reads there. Without one, or when its
  commit is gone, it is the first row in sight that is still there, and at the top nothing, where new commits show up. When
  none in sight is there any more, the graph is shown from its top.
- The place of the list is set only when a row would move: to set the same place ends a scroll that glides.
- What is open or picked is looked for in later rows only while it is missing. In 94,000 rows with an open commit
  each piece would else cost two frames.
- A graph is shown once its first rows are here. What is open or picked can stand below them, so it is gone only
  when the graph was read to its end without it.
- What is compared is held by the ids of the press: the rows of the answer are those of a graph that may have been
  replaced meanwhile.
- News of the open commit, such as the picture of its author, leave the focus, the opened message and the place it was
  scrolled to as they are. A focus is given back without a scroll, since the user may read above or below it.
- The keys stay on the file they were on when another list of files comes, and go to the button that closes the
  details when that file left the list. By its place alone, Enter would open another file.
- The files of a commit are a tree whose folders fold, or a list; the button for it stands below the one that closes the
  details, where it takes no row from the files. What is folded is forgotten with the commit.
- The button that closes the details has a column of its own. Over the files it hides the kind of one, and a press on
  that closes the details. In a narrow tab a message that is cut leaves them half of the height, and never less than three rows; both parts scroll by themselves.
- The ground of the details goes from one edge of the list to the other, and the lines pass over it, so that they are seen
  as one place in the graph. It is the editor's with a little of the color of texts, which is lighter in a dark theme and
  darker in a light one; no color of the themes does both. The colors of the lines are chosen for that ground, and
  those of git's marks have a little of the color of texts, or the green of a light theme could hardly be read on it.
- With high contrast the details have the background of the editor, on which the colors of git's marks reach a contrast
  of 4.5; their border tells them apart. A mark under the pointer has the color of the text for the same reason.
- What stands below a message is in sight without a scroll: the message is cut to as many lines as leave room for it, by
  what is really drawn, and `Show all` is there while something is cut. Only the whole message scrolls, or one of which not
  even a line has room.
- The name of a file has the color of git's mark for its change, which is read before the letter at the end of the row. The
  icons are the same for every kind of file, since a page cannot use those of the user's icon theme.
- The details are as high for every commit; a height that follows the text would move the rows with each. In a narrow tab
  they are higher, since the files stand below the message there and each would have room for a line or two.
- What is told in the details is drawn by the code of the side bar. The page has no way to make HTML of a text.
- Only commits that can be joined are picked together. A press with Shift or Command on another one keeps what
  is picked and says why: to let go of it without a word looks as if the graph had forgotten it.
- What can be done with several commits stands in the place of the names of the columns, which is there all the
  time, so that no row moves when it comes.
- A menu has everything at once, in groups with a line between them. What is hard to take back needs no hiding: its name
  ends in `…`, and it asks first. Only the references of a commit have menus of their own, for these are about something else.
  A copy says of what it is, as `Copy Tag Name`, since the menus of a tag, a branch and a commit look alike.
- What opens the page of a pull request has the icon of every press that opens a page of GitHub (`src/extension/DETAIL.md`).
- The menu of a commit has one entry for its pull request, whatever is known of it, and it is there from the beginning. GitHub is asked
  when the menu is drawn, and the answer is written into the same button (`follows`): an entry that came or went would put another one
  under the pointer just before the press, and a button made anew would lose the focus.
  - A number with a page can be opened at once, also while nobody has confirmed it, as in a code lens. When GitHub names another one,
    the entry says that. A press opens the page of the number that was seen, so the number goes to the host with it.
  - An entry that opens nothing is dimmed and says why in its title. `Look Up Pull Request` stands in its place while the
    user wants to be asked first; the menu stays open for the answer.
  - Each answer carries the number of the request that followed the commit. One that comes late is for a menu that is closed, and must not
    be read in that of another commit.
- Two commits are compared from their menus, first one and then the other, so that keys can do it too. The
  first is remembered by its id, and only until the page opens another repository.
- Which columns are shown is the choice of the user and which rows is that of the view, so a column is hidden
  at once while another order waits for the host.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-graph-view-lanes — where rows and lines are

- Every line of a row leads to its parents, checked by following the drawn lines from the last row
  up, for made shapes and for random graphs; pieces give what all rows at once give, and any range of rows its part; the leftmost
  lane is taken, again after a line has ended; a parent named twice gets one line.

### AC-graph-view-rows — which rows there are

- Pieces give the rows, lanes, colors and ids that all rows at once give; the row of the changes leads to
  `HEAD` also when a later piece names it; no line has the color of one beside it where it begins.

### AC-graph-view-places — where rows are on the screen

- A row lies below what is told under an earlier one, and a height finds it again; rows are drawn beside
  those in sight, and a short scroll draws none; the graph begins at its top unless `HEAD` lies further
  down.

### AC-graph-view-in-sight — what stands at the top after another graph came

- The first commit in sight that the next graph has stays where it is; without one the graph is shown from its top. The host hears when the
  first commit comes into sight or leaves it, also when no other rows are drawn for it.

### AC-graph-view-opening — how far the graph scrolls for the details

- The opened row stays; it gives way as far as the details need, never above the upper edge; a row out of sight
  comes into sight.

### AC-graph-view-words — what a row says

- The current branch comes first; a branch and the same one of a remote are one label; every title is that of git, also of
  a merge; a date has its year and its hour; how many references are
  named by the room of the titles.

### AC-graph-view-loaded — a graph as it is told

- Rows of the page and of the host; the row of the changes that comes and goes; texts that stay with their commit in the next graph; the old graph until the new one is placed.

### AC-graph-view-arranging — picking and moving commits

- What each place between and on rows means, also over rows of other branches; a plan from the first
  commit that changes; none for a move that changes nothing or leaves the last commits of the branch.

### AC-graph-view-picks — which commits are picked

- They stay with their commits when the rows change. Those that are gone are told once and let go; those that may still
  come are waited for. A choice that cannot be made changes nothing, nor does a drag that is given up, also when the rows are
  others by then; a choice that was made since stays.

### AC-graph-view-bar — what the bar says of the branch

- What can be pulled, pushed and gone to, with how many commits, or why not; no dot for a branch that is gone on its remote.

### AC-graph-view-branches — the list of branches

- What is one line; what a press chooses and lets go of; the order at the opening with and without a choice, and that it holds while branches part, meet and are checked
  out; a chosen branch that is gone; which names have the words that were typed.

### AC-graph-view-facts — what is known of the repository

- What was told last of it, with the columns the user chose; another one has none of its references. A choice counts at once, whatever is told
  of older ones, until the host has answered or refused it.

### AC-graph-view-keys — what each key does

- Every key of the graph, at the ends, without a picked row, and on rows that cannot be moved.

### AC-graph-view-search — what was found

- The first one from the picked row on; the ends meet; answers to an earlier search are passed over; the
  same search in a graph that is read anew moves nothing; what is said when nothing or no pattern is found; which letters
  of a text were found.

### AC-graph-view-questions — what is asked before an operation

- A title, at most one line of facts that were read, and git's own options. A question foretells nothing of what git will
  do: what was foretold was wrong in every state that nobody had thought of. Only what joins or moves commits, which is
  the graph's own work, says more: where the others will lie, which signatures go and which hooks do not run.
- `Cancel` is ready before what is hard to take back. A branch that is not merged is deleted by force without a box to
  tick: the line says that it is not merged, and git would else refuse what was just agreed to.
- Which operations are not asked about; the name first; what counts
  as the same question.

### AC-graph-view-pressing — a pull and a push of the bar

- When they run at once and when they ask, those of a menu always; the question after the fetch, with its facts, and none over what the
  user does by then; a second press while the first runs.

### AC-graph-view-agreed-pull — a pull that was agreed to with a switch

- When it begins, when it is left out and what is said then; text that is not saved; that the host hears nothing of what the page does itself.

### AC-graph-view-remote-switch — a press on a branch of a remote, over the real host

- No local branch of its name; one that follows it, also while it is hidden; one that is checked out, that follows another one or none, or
  that another worktree has; another name for it. What is held while the other way is read, and what stays when that is refused.

### AC-graph-view-switch-pull — a switch with a pull after it, over the real host

- Behind, ahead, both with a setting and without one, and gone on the remote; a cancel of the pull; a switch that git refuses; a pull that is
  not chosen; one question where text is not saved.

### AC-graph-view-menu-pull — the pull request in the menu of a commit, over the real host

- GitHub is asked about no row, and about one commit when its menu opens; a late answer in the same button; the page of the number that was
  seen; each reason; a press that looks it up; nothing of another commit; nothing followed once the menu is closed.

### AC-graph-view-answering — when a question can be agreed to

- Options that one is needed of, alone and in a group; one of a group that is taken takes the others back; a text that is
  missing, that may be missing and that is too long, which is counted as it is written.

### AC-graph-view-dragging — what is said beside dragged commits

- Joined with a commit, between two, above the first and below the last; one and several; a place that takes no drop, and
  why.

### AC-graph-view-more — what is shown of the graph

- The columns, the order and what else decides the rows, each as it is now and as it would be after a press;
  two commits to compare, the older one first.

### AC-graph-view-targets — what something is about

- A drag ends as well when the browser takes the pointer away, as for a finger that scrolls: the next press would else
  drop what nobody holds any more.
- The press that begins a drag picks its row, as every press does. When the drag moves nothing, what was picked before
  is picked again: the details that are open would else be about another commit than the keys. It moves nothing also when the
  question after the drop is cancelled, when the move is refused, and when other commits come during the drag. What was
  picked is then found by its ids, and left alone once the user has picked something since.
- The release of a drag is no press, however the drag ended: by a drop, by Escape, or because the graph changed. The
  browser makes a click of it when it ends in the row it began in, which would open that commit and take away the line
  that says why nothing was moved.
- What the host tells while the user holds a button down waits until it is let go of (`createPressHold`), and is then taken in its order. The model waits as
  well as the drawing: a press names a row by its place, and with other rows in the model it would open another commit than the one
  that the user saw.
- A menu, a key, a button and a drag on a row are about the same commits by one rule: all that is picked
  when the row is one of these, else the row alone. The keys can stand beside those that are picked, and a
  menu that is about two things at once does something nobody saw. These commits are told once, by their
  ids, when the menu opens or the button is drawn. When one of them is gone by the time of the press,
  nothing is asked, the number of picked ones is corrected and the reason is said.

### AC-graph-view-speaker — what the page says and keeps

- A press is told from what the page says by itself.

### AC-graph-view-told — nothing that the host tells is passed over

- Each fact, each result and each value of an answer changes what is told when it is another one, or a reason
  says why not. Every part of a value is changed by itself: changed as a whole, a value hides that one of its
  parts is told nowhere. A value that is added does not compile without one of both.

### AC-graph-view-real — what the operations really tell

- For what is lost most easily, the facts and the answers of real operations on a repository: a branch whose
  remote refuses or has more, a hard reset, an aborted rebase, a stash, one that
  could not be dropped, a pull
  that a setting decides, a rebase that moves other branches. Facts made by hand say what their author knew.

### AC-graph-view-host — choices that the real host has answered

- Each filter and each entry of the view that goes to the host is shown as chosen afterwards, keeps those before it, and
  is taken back by another press. A test of one side alone cannot see that both wait for the other to remember.

### AC-graph-view-seek — a commit that another view named, over the real host

- It is picked and on the screen: in the open graph, in one that is opened for it, and once its row was read. It is given up
  when the user goes elsewhere, and for another one. What is said when it is hidden, on no branch or not in the clone; and
  the button that clears the filters and goes there.

### AC-graph-view-outcomes — what is told after an operation

- Each kind of end; the way back, also to the commit of a `HEAD` on no branch, which no question tells of; what to do next where a second try would end alike; nothing twice, and of another stash not that it was yours; no commit
  where `HEAD` did not move; what git said of an abort that ended well; a switch that was done although git ended with an error.

### AC-graph-view-turns — the icons of the bar

- They turn as long as one of their runs goes on, whatever becomes of the others.

### AC-graph-view-refreshing — the icon of `Refresh`

- It turns for a press until all is read, and round once at least; not for a reading that nobody pressed for, nor until the end of one
  that began before; no check when git failed, the press was refused or a repository was opened.

### AC-graph-view-refresh-button — `Refresh` on the page

- A press asks the host for all and turns the icon, and what the host answers ends it, each kind of answer.

### AC-graph-view-bar-presses — `Fetch`, `Pull` and `Push` on the page

- Each runs without a question and does nothing while it runs, and again once that ended; the others go on; which branch is pushed.

### AC-graph-view-left-question — a question that is open when another repository is shown

- What was written in it can be copied, also a name that was refused before; nothing is said when nothing was written.

### AC-graph-view-notes — how an end is shown

- Which ends are told, and which of them ask for attention; a short one whole, a long one with the words of git behind it;
  the run that a terminal is opened for; one button for many ids; one short line for what went well, with whole ids in the
  log.

### AC-graph-view-standing — what is told as long as it is so

- What git is in the middle of, files that a stash left in conflict, references that could not be read, a failed read, a lost watch and a missing index;
  and why there is no repository, or why one may be missing.

- Several picked or reverted commits get no `Continue`, since it could leave one of them out and say nothing: the line has the
  command for a terminal.

### AC-graph-view-operating — the way of an operation

- Read, asked, run; read again after a change; asked again when that says something else; the number of
  its graph; only the last one waits, and goes on when a question about another one is cancelled; whoever began one hears when nothing
  comes of it, also when the question about another one takes the place of its own.

### AC-graph-view-unsaved — text that is not saved in an editor

- Each operation that changes files tells of it and asks, and no other one does; another file of that kind is asked about
  again.

### AC-graph-view-stopping — what is said of a stop by force

- A rebase that git was torn out of leaves out a commit when it goes on, without a word. So the question before the stop has it
  aborted: nothing tells it from an ordinary stop afterwards.
- That everything is as before is said of no operation. git leaves more behind than one looks at: a branch that it moved
  along, or what was staged and comes back unstaged after `merge.autoStash`. So each thing that is known is told by its
  name, and what is not known is left out: a user who believes a promise too many does not look for what is missing.
- An abort gives where `HEAD` was, and what git had put away for a merge, whether it was done or failed: git forgets the
  second before it brings it back. The end of a rebase gives where the branch was, since nothing leads there any more.
- An operation that stopped again without a conflict has not failed, and says so.

### AC-graph-view-menus — what a menu offers

- Each kind of target, a branch of another worktree, a stash, the groups and the lines between them, and names as they are.

## Last Updated

With every change to where a row is placed, what a segment says, or what a row tells.
