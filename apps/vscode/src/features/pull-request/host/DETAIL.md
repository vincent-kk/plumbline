# pull-request/host — Contract

## Requirements

The requirements are the cards `prv-1` to `prv-11`.

## API Contracts

- The reviewer is one view with two steps, which are never in sight together: a list with one pull request beside it, and
  then the commits and the files of one. A narrow side bar has no room for both, and code belongs into the editors.
- `pull-request/view` draws the page. `types/toPage.ts` has everything that it is told and `types/toHost.ts` everything that it may
  say. The state is here and not in the page, which ends whenever VS Code hides the view: it says `ready` when it is made
  anew and is told all of its step. Else it is told only what is new, so that a tick does not send thousands of files.
  So the page has to keep what it was told: the files are often read before the commits, and are not told again with these.
- What the page says is read by its shape and its limits, and the numbers, commits, files and filters that it names count
  only while they are among what is shown. A link of a description opens only when it leads to the web, by a press. `send`
  is the only one that writes to GitHub.
- `createReviewView` is the one way to the page. It may load its own script and the fonts of the icons, and nothing of a server.
- The first list is asked for once, when the view is first seen: also when VS Code brings the view back after a start, since a
  view that is open and empty looks as if it had failed. That costs such a window two questions. When a pull request was
  opened from elsewhere before, it is asked for on the way back to the list, or when that one cannot be opened, in the same repository.
- A list has its rows from one question and the decisions and the checks of these from a second one, since both in one took
  three times as long. `marks` says whether the second one was answered, so that the page keeps their place free. When it
  fails, the rows stay without them.
- The numbers of the three lists come with the first page, and stay while another list of the same state is asked for.
- The list belongs to the repository of the active file, or of the first folder without one, when it is asked for the
  first time. It stays there: a refresh and another list ask for the same repository, whatever file is in
  front, since neither says to change it. It looks for another one by itself only when the worktree is gone from the disk.
- The choice of a repository has every repository of the window with each of its remotes,
  once for all worktrees of a repository, since they have the same pull requests. The name of the folder tells two clones
  apart. A repository without a remote on GitHub is not among them, and one that could not be read is left out. They are read
  beside the list, which does not wait for them, and only when the list is asked for: a repository that was
  opened since comes with the next refresh.
- Where no list says it, as for a number that the user gives, the repository found last counts while no file is in front,
  as when a diff or a side bar is. A pull request opened from a row or a line counts as well, and a worktree whose
  folder is gone no longer does.
- The repository chosen among several remotes is remembered for its git folder in this window only.
- After GitHub has said until when its limit lasts, a press on the list says so again and asks
  nothing before that time, since GitHub may block a client that goes on asking. It is an hour at most, by the same rule as
  for a line. A sign-in does not end the wait. The tracer has a wait of its own: either may ask once more than needed.
- Titles, names and paths are of whoever made the pull request, so they are cleaned before the page is told and in every tab. Only the path of a file is told as it is, since a press
  names the file by it, and the page draws it by a function that shows what would turn it round. A message of
  VS Code also draws `[words](address)` as a link, which can run a command: `tellUser` is the one place that
  writes a message, and leaves none.
- A pull request costs one question, whether it is looked at beside the list or read at once, and nothing when the user goes
  back to the list and to it again. Its commits are fetched only once it is read. The commits, the files of all changes and
  those of one commit come from the repository.
- A window can be open for days, and one pull request can have thousands of files. So of what was read only the last ones are kept,
  as many as `KEPT` says, and the rest is read again when it is wanted.
  - A pull request stays beside those while something is sent to it and for as long as an answer of GitHub can lack what was sent
    (`SENT_STAYS_SECONDS`): only this window knows of it then, and the comment would go from the screen as if it was lost.
  - A comparison stays while it is in a tab. Some of those in no tab any more are kept too, for the user can go back to one that
    another took the place of.
  - What the user wrote and has not sent is never dropped from the memory before it is on the disk, also when the disk refuses it, when the
    window closes and when another window writes. What waits stays also after that, for however many pull requests.
  - Of those of which nothing waits, the last ones that were opened are kept with what was sent, by which a review of another window is
    known. A list looks at all of its pull requests, so it keeps nothing for them: the one that is open could be pushed out.
  - That a tick fell since its file changed is written nowhere. For a pull request beyond the last ones the file looks like one that
    was never read, as in the next window.
  - The reviews that are known to have arrived are no work of the user, but none may be forgotten too early: a lost review is looked
    for among the others, and what waits is let go of with it. So the id of each is written into the file of its pull request, by
    which a window that is opened again and a second window know it too. That file goes a day after nothing waits any more, and a
    review that old is never taken for a lost one, since `matchReview` takes none that is older than `CLOCK_DIFFERENCE` before the
    lost one left.
- What a window knows of a pull request is shown at once when it is opened again, with `isRenewing`, and GitHub is asked
  behind it. The commits are compared again only when the head or the base branch is another one. A commit that is picked
  stays picked unless it is gone from the pull request.
- An answer that was on its way while something was sent can be from before that, and would take it back. So it is asked for
  again, until nothing was sent meanwhile, also not while what waits on this machine was read by that answer.
- A comment that was sent is shown at once, by what was sent. GitHub can tell of it before that or after, in any page, and answers a
  review with the id of that alone. So each conversation comes with the id of the review that began it, and of what was sent as many
  are shown as GitHub does not tell yet. Shown twice it would look like a mistake, and missing it would be sent again. A new answer can
  come from a server of GitHub that does not have it yet, and the draft is gone by then. So for a minute (`SENT_STAYS_SECONDS`) it stays
  although such an answer does not tell of it, and one that was deleted on GitHub in that time is still shown. Then the answer counts alone. The same pull
  request that is opened from another worktree while it is sent shows it after a refresh.
- The conversations of an answer before stay while the pages of a new one for the same head and base branch are read, and all of the new
  ones take their place with the last page. They have no number, so that the two cannot be joined. Else their numbers would
  drop and rise again, and the boxes of the comments would be made anew. When a page fails the old ones stay, and that is said.
- More than a hundred files or conversations need further questions, which go step after step once it is read. Each step
  asks for files from the start and from the end at once, and its files are told when both have come. Until
  then it is `unknown` whether the user has read a file. When one of them fails, the files stay and the answer is asked for
  again from there.
  - Where a page begins only the one before it tells, by a text of the server. The window remembers these for the last answer about the
    same commit. When the pull request is read again it asks for up to six pages side by side by them, which leaves two of the
    eight requests that the client has at once to what the user does. A page is taken in its turn and only when the one before it ended
    where it began, so that the result is that of one after the other; from the first that ends elsewhere, and for
    another commit, they are read so. Once one fails no other is asked for, also before its turn: GitHub can shut out a client that goes on. Those that were asked for before something was sent are asked for again, one after the other.
- A number or an address that the user gives, and a press in a hover or on a line, lead to the files. Until the pull
  request is known it stands beside the list, where it is also said why it does not open. A press on another one or on
  a list ends that.
- Opening another pull request or asking for a list ends the work for the one before, a running fetch included. To hide the
  view or go back to the list does not: the user may look at a file while a fetch runs.
- Several base commits are told whether or not the counts agree, since they agree by chance too.
- A diff that differs from GitHub's counts says so with both counts, and so does a list of commits that has another
  number of them. Without a base there is no diff. `retry` asks again for everything that is told to have failed and for
  nothing else. A sign-in alone asks for nothing, since the user may have signed in for something else.
- A dependency that throws counts as a failure without a reason, so that nothing is said to be
  loading for good.
- Whether files are a list or a tree is the setting that `Changed Files` and the graph follow too; a press in the page
  changes it there.
- The files appear once the filters have judged them; before that, files a filter that is on
  would hide could be opened.
- The filters are the user's setting, read for the folder of the pull request's worktree, toggled
  by a press each, several at once. They stay chosen for the next pull request of the window. Each is told with the
  number of files that it hides, and the page is told which files are hidden. A pressed filter says that it is being
  applied until git has judged; the files stay those of the judgement before.
  Each filter is judged apart: it says itself that it cannot be used, or that it hides
  nothing, which mostly means a rule that is not what the user meant. A filter that cannot be
  used hides nothing, and the others still hide.
- A file that is pressed opens beside the page, and the page keeps the focus: the arrows go on to the next file, as in
  Source Control.
- A file opens as a diff of two read-only documents, also when the pull request is checked out. A review is read, and a key
  that is pressed there by mistake must change no file. `Open File` at the top leads to the file on the disk, where it can be
  changed and the language features work.
  - It is there for each file of all changes that is there after them. A press opens the file while what is checked out has the head of the
    pull request in its history, and says else that its commits are not checked out: the file of another branch would look like
    that of the pull request. On the branch itself they are missing until the user pulls, so the message names both ways. It is asked at the press, since the branch can change while a comparison is open.
    Where the end of a shallow clone can hide the head, it says that nothing here tells, and the file stays closed: it can be another one.
  - It opens the file at the line of the cursor, or at the first line in sight after a scroll.
- The documents are read as UTF-8, whatever encoding the user set for the file:
  this module gives VS Code their text, so a file in another encoding shows wrong letters there.
  A submodule has no text to open.
- A pull request given as an address must be of a repository the remotes name: its commits come
  through a remote, and an address must not make git reach another server.
- Lines that differ in comments alone have faint letters in the comparison that a press opens. A line of code that is
  dimmed is a defect, and a comment that is not is only a nuisance: whatever is not known stays as it is.
  - The letters are faint because nothing else can be: VS Code paints the background of an extension below the green
    and the red. They fall below a contrast of 4.5, so they are as usual where the cursor is, and the first line of
    each place says `comments only` once, which a look alone would leave to be guessed. Those words have a border and
    smaller letters: behind the `/**` of a long comment they would else read as its first line. A place of empty lines alone,
    which is judged as a comment is, says nothing: it is none, and there is no letter to dim.
  - The comparison opens before it is judged, so that a press does not wait. The judgement starts once VS Code has
    answered: after two quick presses it tells only then that the documents of the former tab are closed, which would
    end the judgement of the new one. A comparison that another one overtook is not judged. The judgement ends with the comparison,
    and an answer to one that was ended is not told: it only looks like a file that could not be read.
  - Only the pair of documents that was opened is dimmed. The document on its right can stand
    in a comparison with another commit, where the same lines mean something else. The same pair in two groups is dimmed in both. VS Code gives an editor inside
    of a comparison no column, and names the two documents of a tab.
  - A place is one change with both of its sides, and the cursor of either side makes both clear: to read a comment that
    changed is to compare its two texts. The button to the next change moves the right cursor also while the left side
    has the focus, so the side in use alone would leave faint what the user went to.
  - The right side is dimmed only as long as it has the text that was judged. The text of its document is compared right
    before its letters become faint, and an edit after that takes all of the side out of it: a quote that is typed at the
    top can make code of every comment below. Then it has no places, so the left ones are clear by the left cursor alone.
  - So code is not dimmed in whatever order VS Code tells of documents, which it promises nowhere: what changed while the
    comparison was opened, while it was closed or on the disk is another text. If it tells of the former tab after
    the new one is open, the dimming is missing until the file is pressed again.
  - The side is judged again when a press opens it again, and not at a save, since the judgement is for what the pull
    request proposes.
  - `Open All Changes` dims nothing, since all of its files would have to be judged at once. Its documents close one by one, by the
    thousands, so a document of no comparison that was judged has nothing drawn again.
- `Open All Changes` opens the visible files that `pageAround` of `tools/revisions` chooses: all, or 1,000 around the one that was pressed last. With more, VS Code stands
  still so long that it looks like a fault. The title says which, and no message does, since the tab stays as long as
  somebody can miss a file.
  - The two buttons at its top right open those before and after, in its place. The address of the tab (`plumbline-cut-review`) has both commits, the title, which files are
    open and the names of the filters that were on, so that it works after a restart too, when the reviewer knows no pull request. The scheme and the form of the query
    stay as they are for that reason. When the filters hide all files on that side by now, nothing opens and that is said.
  - The comments know every such tab by the title that the one with all files has (`wholeTitle`).
- `Compare Code Only, Without Comments` opens both texts of a comparison without their comments, as two documents that nobody can
  edit. It stays on for the window until it is turned off, as the heatmap does, since whoever reads code only does so in the next file too. Lines of comments alone are left out: with empty ones in their place, a comment of one side would stay as a
  block of color without a text, which catches the eye before the code does.
  - The numbers of the lines are therefore others than in the files, and only the title of the tab says why. They are
    not turned off: VS Code draws the next comparison in the same editor and keeps them off there when the extension
    ends without giving them back. The extension changes the options of no editor.
  - Two buttons take turns at one place, and the icon tells what is seen now: `<!>`, from a comment of HTML, while comments are shown, and `</>` while they are
    left out. The name says what a press does. Both have the same brackets, so that only what is between them changes.
  - One of them stands beside every comparison that a press opened, from the moment its tab is there, whatever the language is and whether the file
    has a comment: a user can want to read code only from any file on, and buttons that come later would move the others. It is found by the documents of
    the tab in front, holds a path and two commits and no text, and is forgotten with the tab.
  - While it is on, a file that is pressed is opened once its comments are read, and its own comparison is not seen first. When another file is
    pressed meanwhile, or the user went to another tab, it is not opened any more. `Open All Changes` opens the comparisons themselves.
  - A file of which nothing is left out is opened itself: its language is unknown, it is too large, it cannot be read, only its comments differ, or it has none.
    Its button is `</>` all the same, since the mode is on, and turns it off without a change of the tab. After a press that turned it on there a line of the status bar
    says for a moment why the comparison stays as it is. A message would have to be put away each time. The line tells only of the texts and not of the code: a comment that comes
    between a directive and its line changes what the directive speaks of.
  - A pressed file that is in a tab without its comments already is shown there, and nothing is read for it. The only commit of a pull request has the
    same texts as all of its changes, so what belongs to the tab is of the last press.
  - The tab of the last press can come while the next file is read, as when somebody goes down the list by a key. That is no step to another tab.
  - `Compare With Comments` turns it off. From a comparison without comments it leads to the comparison itself: that is
    opened again, judged again, and the tab without comments is closed. VS Code shows the place that was seen last; no
    line is looked up, since the lines have other numbers there. The way back is known as long as the window and
    the tab: in one that VS Code restores there is no button.
  - `Open File` stands beside it where it stands beside the comparison itself. Without it every button at its left
    would move by one place between the two, and a user who goes back and forth would press the wrong one. The judgement
    tells which line of the file each one was.
  - The texts live as long as their documents. A tab that VS Code restores after a restart says that its text is gone. When the comparison cannot be opened and
    has no document, its texts are forgotten at once, since none would be closed.
- A filter can hide the files that differ in comments and empty lines alone, apart from its paths or beside them. A file that could not
  be judged stays, and the filter says how many of them no other one hides: the user would else believe that all of them
  have code to read. A file in a language without a parser stays without being counted, since a pull request can be full of
  them. Of a commit with nothing before it no filter can be used, as there is no commit to compare it with.
- A tick and a comment wait on this machine until the user sends them, so that they outlive the window. Nothing asks GitHub
  about them, and a page that marks a file at once is told what holds: after a write that failed, everything again.
  - The file of a pull request in which nothing waits is removed a day after the last line: another window can be about to
    write into one that was just emptied. That is done when it is read, and for all files when the view is first seen in a
    window: what was sent or deleted would else stay on the disk for as long as nobody opens that pull request again.
    `nothingWaits` alone decides for both. A file with a line that nobody can read stays, and one that cannot be read or
    removed is passed over without a word.
  - While something waits the file only grows, by the whole form at each pause of a user who types. It is never written anew in a shorter form:
    another window can add to it at any moment, and its lines would be lost.
  - Of two presses on the same box the second one is judged by what the first one left, also before that is written.
  - They are operations that are only added (`types/unsent.ts`), since several windows have the same pull request open: one
    that wrote a whole state would undo what another one did. What is kept is read again whenever the pull request is
    asked for and before a comment is written. When it cannot be read, that is said, or it would look as if nothing waited.
  - They belong to a repository, a number and the account that was told with the answer, so that nothing is sent by another
    account of the user.
  - A tick is what differs from GitHub, with the id of the content that was read. A file that GitHub has not told of
    counts as not read: it can be ticked and sent, and a press that takes that back leaves nothing to send as long as no mark of it
    has left. The page names the commit that it shows, and a tick on files of another one than is read by now is taken back in sight. It goes once GitHub says the same, and
    falls when its file has another content by now: nothing is sent as read that the user has not seen. In this window the
    file is told as `dismissed` then. A window can be behind, and would let go of what another one has ticked in a newer
    commit. So it judges only the ticks that it read right after an answer of GitHub and those that were pressed in
    it since, which a further page of files can settle, and only by the comparison of the commit that this answer calls the
    newest. Those that it reads at another time, as for its list, wait for the next
    answer. While comments keep the reviewer at an older commit, no tick is judged.
  - A comment belongs to the commit that was read, for its line is counted there. While one waits the reviewer stays with
    that commit, also in a new window, and says that there are newer ones. They are shown once the last comment is sent
    or deleted. While only ticks wait, new commits are shown at once. A second window that already reads other commits keeps
    no comment, since a review has one commit.
- The verdict and the message of a review are unsent work like a comment, in the same file and of the same owner. The page
  shows them and keeps none, since it ends whenever it is hidden and what it is told can come too late.
  - The page says `draft` at each change. The window knows it at once and writes it down half a second after the last one,
    before a review is sent, when the page goes out of sight and when the window ends.
  - The page is told a `draft` only when the form is to hold something else than the page said last: for another pull
    request or account, for a new page, after a review has arrived, and when another window wrote something else. A refresh
    that brings nothing new tells none, or it would take letters away that are written meanwhile.
  - Each `draft` that the page is told has a `turn`, and `draft` and `send` give it back. What comes with an older one was
    said of another form, by a user who had not seen this one yet: it is passed over. Without it, a letter that is typed
    while GitHub answers with another account would be kept as that account's.
  - The last window that writes counts. The text that is taken from the sight of the user by it is offered to be copied,
    unless it was sent, empty or the same. What is on the disk is read before it is written over, so that a text that this
    window has never shown is offered as well: its own window can be closed.
  - One file that cannot be written holds up no form of another pull request.
- `send` carries no words. It sends the verdict, the message, the comments and the ticks at once, a review first. It begins with one question:
  whose sign-in it is and which commit is the head by now.
  - Refused before any request: a workspace that is not trusted, another verdict than a comment on the user's own pull
    request, a request for changes without a message, nothing to send, and comments for other commits than those that are
    shown. After the question: another account than the one that did the work. A second press while the same pull request
    is sent does nothing and says nothing, in whichever worktree it is shown.
  - A press is refused once when a review has arrived from another window since the user was shown the form. It can have said
    the same, and the form no longer does after a change here.
  - Nothing goes that the user did not see when they pressed. What waits is read again before the question, after it, and
    once more after the attempt is noted. When the form says something else by then, nothing is sent and the form shows
    what is new. A comment that is gone by the second time is left out, and one that goes after it ends the attempt.
  - Files can be ticked while a review is sent, and the last word of the user holds, in another window
    too. An `untick` with `was` lets go of that very tick
    and of no other one. A `mark` stands on the disk before a mark leaves, so that a press that comes later knows that GitHub can have it.
  - The review is for the commit that was read. GitHub marks files in the head, so when that is another one the ticks
    stay, and the new commits are shown. Those whose file is the same there are still ticked, and the next press sends
    them. The page knows before the press when that is known, by `isBehind`, and afterwards by `newHead`, which is told
    also when no tick stays: the user has to learn that the review is for an older commit. A review that is found is told
    with the commit that it was sent for. A commit that
    arrives between the question and the marks is not noticed, and its files would count as read.
  - An approval of a commit that is not the newest is sent like any other review.
  - Before the review leaves, an `attempt` with all of it is written beside what waits. What GitHub answers closes it: the
    review `arrived`, or it was refused and all of it stays. The one line `arrived` takes the comments away and the form
    too, as long as this says the same, so that no crash and no lost message can leave one of them behind. To send a mark twice changes nothing, so
    its `mark` is closed by nothing.
  - When no answer came, nobody knows whether the review arrived. The attempt stays open, also past the window, and the
    next press looks for the review first: one of the same account, commit, verdict, message and comments, written since.
    It is not sent again when it is found. `Since` is by the clock of GitHub, which it tells with the answer to the question;
    without that it is by the clock of this machine, which may be five minutes fast. A dismissed review does not tell its
    verdict any more, and is taken for the one that is looked for when all else is the same.
  - A press waits for an open attempt: 15 seconds after an answer was lost, since GitHub gives up a request after 10, and
    45 after one of which nothing more is known, which another window can still be sending. The message says from when on
    it can be pressed. Of two windows that press at once the first attempt in the file is sent.
  - What arrived is taken into what the window knows, without a question.
  - The page tells what became of a press. When no page of that pull request is seen that can hear, a message of VS Code says
    what did not go, and the status bar says for eight seconds what arrived: that is good news, which need not be
    closed. A page that is loading cannot hear: it hears nothing before it says `ready`.
  - Empty lines before a text and the room after it are not sent. The room before its first line is, for it makes code of it.
  - After a failure nothing more is sent, what did not arrive stays, and the reason is said, in GitHub's words for a refusal.
  - Not tried on the real GitHub: what it says to a commit that a forced push took out of the pull request. Whatever it
    says is shown, and all stays.
- The head has a button that checks out the branch of the pull request in its worktree, by one press and without a question.
  With that branch `Open File` leads from a comparison to the file, where definitions, errors and edits are. Nothing else is
  ever checked out, also not when a review is opened: the user may be in the middle of something.
  - For a branch in a fork, and for one that was deleted, a local branch `pr/<number>` is made of the commits that GitHub keeps
    by the number. A branch of a fork can have the name of one that is here and is another one.
  - On that branch the button goes back to where the user came from, a branch or a commit, and from one pull request to the
    next still to that. The way back is kept for each worktree also after the window. It is forgotten
    when the user is seen on another branch while the files of a pull request are shown, since who comes back then did not
    come from there. Who leaves the branch and comes back while they are not shown still has the old one. Without one
    the page only says where the user is.
  - git decides about changes that are not committed: it takes them along or refuses, and its words are told. Nothing is put
    away for the user. A branch that has commits of its own is switched to and not joined, and that is told.
  - While the remote is waited for, another press stops that. There is no limit of time, since a fetch that is only slow would
    be ended too, and a remote that never answers would else keep the repository from every other operation. Nothing is switched when
    something else was checked out meanwhile.
  - A local branch that follows another remote is not the one of the pull request, whatever its name is, and is left alone.
  - The button follows what is checked out by whomever, as long as the files of the pull request are shown.
  - Nothing of the review changes by it, and no message is shown when all was done: the page shows it. A comparison that was
    open stays as it is, and one that is opened afterwards leads to the file.
- Comments stand beside the lines in VS Code's own boxes, once a press has opened a comparison of all changes.
  - A box takes a comment only on the lines of the new side that GitHub shows with a change: it refuses a review as a whole
    for one other line.
  - Those of others are shown where GitHub has them and as plain texts, so that no picture is loaded and no command is a
    link. They cannot be answered. Only the first twenty
    comments of a conversation are read, and the box says how many more there are. One whose lines are gone, or that is about a whole file, is counted in the row of its
    file and has no box.
  - They stand beside a comparison without comments too, by the numbers of the file, and a comment that is written there goes to the line that the
    user saw. A conversation of a line that is left out stands at the next line that is there, or at the last one, and its title names the line and
    says so: without it, what others said of a comment would be passed by. Lines that were left out between the ends of a comment belong to it.
  - A comparison has boxes and takes a comment only while its pull request is read, at the same commit: a tab can be older, and the buttons open
    from it again. What is written there would go to another pull request, or to other lines. Whoever keeps a comment looks at that once more, after all
    that it waited for, and gives the text back, so that no single check decides where a comment goes. Two pull requests with the same last commit and other bases have the same document at the right, by which
    VS Code knows a box: what is written while the comparison of the other one is in front is given back too.
  - A comparison that is in no tab has no box while another one of the same file is open, and one without comments has none: VS Code would list a
    conversation twice, or beside a text that is gone. What the user is still typing in a box stays in that comparison, since VS Code tells nobody of it.
    Of those in no tab only the last `KEPT.comparisons` keep what is followed of them, and none is forgotten while a tab of `Open All Changes` is open.
    While a tab of `Open All Changes` is open the comparisons themselves keep their boxes, for it can show any of them, and one conversation twice in a
    list is better than none beside its line. VS Code does not tell the documents of such a tab, so it is known by the title that we gave it, with the pull request that it was opened from:
    what is written there while another one is read is given back. A file that was pressed only while comments are left out has no box in that tab, as one that was
    never pressed.
  - The user is told by the account that asked GitHub, compared in lowercase, and has the mark of `tools/commit-facts`: as the author of
    the pull request, of a comment that was sent and of one that waits. The one that waits has the account's name because
    it has that once it is sent. `accountText` marks what is drawn; whatever is compared or sent has the bare account, for a marked
    one is no account.
  - GitHub takes 65,536 characters in a comment, and what is longer is passed over when it is read again. So it is refused
    before it is written.
  - What the user wrote and what cannot be kept is offered to be copied, since VS Code has emptied the box by then.
  - The comments exist for VS Code only after the first comparison: with them it shows a panel to every user.
- The page is told which comparison is in front, by the documents of its tab, so that its file is marked also after the user
  has gone from one tab to another.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-pr-review-list — the list

- When it is asked for by itself; the rows before their marks, and without them; pages, a refresh and the choice of the
  repository; no request to a host before its limit has ended; each failure with its words, one that was thrown among them;
  an answer that was overtaken is dropped.

### AC-pr-review-repository — the repository of the list

- It stays at a refresh, at another list and at a second press while the first is looked for, whatever file is in
  front, until it is gone; every repository of the window to switch to, each once, by the names of their folders;
  one that cannot be read; one to choose where the first has none on GitHub.

### AC-pr-review-pull — one pull request

- One question for looking and reading, and none for going back; what is told of it, of its commits and of every kind of
  change; what is known at once when it is opened again, and compared again only for new commits; pages, and one that fails;
  another one ends the first; every failure, and what is asked again for it; the files of a commit.

### AC-pr-review-renewed — a pull request that is asked for again

- Its conversations, which stay until all new ones are there, also when a page fails, with the boxes beside a comparison; those of new
  commits, which are shown as they come.

### AC-pr-review-sent-threads — a comment that was sent while the conversations were read

- It is shown once, whatever came before what: the sending, its answer, each page and the disk, at the first reading and at a later one;
  one of several, also with the same or other words; one that GitHub does not tell of yet, for a minute; one whose answer was lost
  and that is found again.

### AC-pr-review-pages-ahead — the pages of a pull request that was read before

- Side by side, six requests at once and no more of them than before; one after the other from a page that ends elsewhere and for another
  commit; more and less of them than before; one that fails; none is asked for after the last one, nor more at once when something is sent meanwhile.

### AC-pr-review-late-answers — answers that come late

- `Try Again` while something else is still read; a tick whose file has changed in commits that came while others were
  fetched; what was sent while an answer was on its way.

### AC-pr-review-filters — the filters

- How many files they hide, for the next pull request too; those of the settings alone; one that is being applied, one that
  cannot be used and one that could not judge; no file is shown before they have judged it.

### AC-pr-review-page — the page

- Everything when it is made anew and else only what is new; the files in whichever order they and the commits are read; what it may load; which messages it may send, by their form;
  when all files can be opened.

### AC-pr-review-comment-filter — files that differ in comments alone

- Hidden by a filter that asks for it, and counted once beside those its paths hide; how many could not be judged; nothing of a
  judgement that was cancelled.

### AC-pr-review-unsent — what is kept

- The later operation about each thing counts; another window adds to it; what is no operation is passed over; the order of
  the presses; a write that failed changes nothing; how many are kept, of which something waits and of which not; what lets a file go, for one that is read and for all of them once the
  view is seen.

### AC-pr-review-drafts — a text until it is on the disk

- It stays while the disk refuses, until a window that closes has written it, and when it was typed during a write; one of another
  window is told of before it is written over, each time and once, also when both write at the same moment.

### AC-pr-review-fallen — ticks that fell

- Told until the files are ticked again, and for the last pull requests.

### AC-pr-review-own-work — ticks and comments

- What differs from GitHub waits, unless other files were shown than those that are read by now; it asks nobody, is there in another window and is counted in the list; a tick that falls or
  is settled, also by a further page, and one of a newer commit than the window knows, which stays; what cannot be read is said; a comment on its
  commit, which the reviewer stays with; what cannot be kept is given back.

### AC-pr-review-two-windows — ticks of two windows

- The last press on a file is what GitHub says after both windows have sent: after another window sent the one before it, or
  removed its file; after a lost answer, also during the sending; when another window refreshes or is opened before the answer;
  while a window still compares the old commit; and when the disk refuses what became of the sending.

### AC-pr-review-form — the form of a review

- Each pull request and each account has its own, also in the next window; when it is written down, and that it cannot be;
  when the page is told it and when not; what the page says of a form that is another one by then; two windows that write.

### AC-pr-review-sending — a review that is sent

- What goes at once and what it leaves; everything that is refused before; other commits by now, with a review and without
  one, and a review that GitHub refuses for them; a part that is refused; an answer that is lost: when it can be pressed again, a review that is found, also in
  another window and with a clock that is wrong, and one that is not; two windows at once, and one that changes what the
  other one is about to send; a tick that is taken back meanwhile; two presses; a disk that is full; another pull request meanwhile, and a
  page that is hidden, with what the status bar says then.
- A review that is known to have arrived is not taken for a lost one that says the same, however many came after it, in this
  window, in a new one and in a second one; nor is one that is older than the lost one can be.

### AC-pr-review-page-rules — rules that the page has as well

- The page imports no code from here, and has the rules by which its button can be pressed itself: it can be pressed exactly
  when the host would send something, for each verdict, message and thing that waits, and for newer commits. The limit of a
  message and the length of a short id are the same.

### AC-pr-review-comments — the boxes beside a comparison

- Their side and lines; plain texts; a conversation that has more of them; boxes that say the same stay; the lines that take a comment;
  one comparison of a file at a time, also when its tab moves.

### AC-pr-review-comment-places — comments where the code has none

- In files by chance: every line of both sides, there and back, with ranges, line ends of both kinds and a last line without one; the lines that take a
  comment; the title of a box whose line is left out; the empty line at the end.

### AC-pr-review-comments-both-ways — the same comments with and without those of the code

- One that is written in either is in the other, once, after the way back and after a new answer of GitHub; the count in the row of the file stays.
- In a tab with several files too, while the file is open without its comments beside it.

### AC-pr-review-foreign — texts of whoever made the pull request

- A title, a name and a branch turn no other letters round, in the page, a tab or a message, and none is a link in a message;
  a description has no such characters; a path is told as it is; a link of a description leads to the web alone.

### AC-pr-review-open — what a press opens

- Both sides of every kind of change, and of a commit against its parent, of which none can be written into; the way to the
  file on the disk, only for all changes, and why it is closed while they are not checked out; all files at once; which comparison is in front.

### AC-pr-review-dimming — what is dimmed

- The judged lines on both sides and no others; the cursor of either side; the same file elsewhere; another text
  before and after the judgement; a closed document; no judgement, a late one and one that throws.

### AC-pr-review-stripped — a comparison without comments

- When it is offered; both texts under a title that says so; no judgement, no difference, and what the status bar says then; a late answer; a text that is
  gone; the way back, what it closes, and none in a restored tab.
- What was offered for a comparison goes once that is in no tab and another one is offered.

### AC-pr-review-code-only — comments left out from file to file

- The next file, also of a commit, opened without its comments at once; turned off from a file without comments, from one of which nothing is left out, and while a
  file is read; a file of which nothing is left out; one that has its tab already; one that was overtaken; the file that the page marks; one button beside every
  comparison, before it is judged, in any language and beside a new or deleted file.

### AC-pr-review-limit — all changes that are too many to be opened at once

- The first ones and those around the last file; the title and the name of the tab; the others page by page by the buttons, in its place, in a window that knows nothing else, and
  without what the filters hide; commits or a repository that are gone; an address that somebody else made.

### AC-pr-review-old-tabs — a comparison of something else than what is read

- No box, no line that takes a comment and none that is kept, in the tab of another pull request and of older commits, after each button, and when
  either came while comments or lines were read; the only commit, whose texts are those of all changes; two with the same last commit, also in a tab with several files.

### AC-pr-review-branch — the button for the branch

- To the branch, to one by the number, and back, also to a commit and from one pull request to the next; by what it is known
  that the branch is checked out; when it is followed and when not; one press at once, and
  another one that stops it; a way back that does not count any more; what is said of each end, in the page or by a
  message; nothing else that the page is told; a workspace that is not trusted.

### AC-pr-review-entries — the ways in

- A number, an address of a repository of the remotes and of no other, and a line's pull request; why one does not open; the
  list on the way back.

### AC-pr-review-kept — what is kept of what was read

- The last pull requests, commits, comparisons and lines that take a comment; a pull request that something is sent to, and for a
  minute after that; a comparison that is in a tab.

## Last Updated

With every change to what is asked, shown or opened.
