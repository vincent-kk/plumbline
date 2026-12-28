# extension — Contract

## Requirements

The requirements are the cards `sh-1` to `sh-15`.
This document records the decisions of this module and the acceptance
groups the tests bind.

## API Contracts

- The graph and the reviewer have one writer and one set of operations, those of the graph, so that no two of their calls
  change a repository at once. The products do not know each other, so `createCheckout` makes the button for the branch of
  a pull request from them here.
  - One press is up to three operations and is told to the views once. It fetches the whole remote, since a fetch of one branch
    alone is no form of the git module, and it asks nothing in between.
  - Where a fetch does not bring the remote branch to its remote-tracking branch, as in a clone of a single branch, the local
    one is made at, or moved on to, the commit that the review shows, and a new one follows none. A remote-tracking
    branch can be there all the same
    and be old, so the settings of the remote decide.
  - The commits of a fork are fetched without a hold: only objects come, and the views would show nothing new for as long as it takes.
  - git moves whatever is checked out, so that is read once more right before the branch is moved on.
  - A branch that only lacks commits is moved on by a call of its own, `merge --ff-only`. The merge of the graph can make a
    commit and its pull can rebase, by settings of the user, and neither takes a commit without a name, as that of a fork.
  - Where the user came from is in `workspaceState`, for each worktree, since it is of no use to another window.
- The graph begins with the repository of the file that was in front last: its own tab is no text
  editor, so that VS Code names no active one as soon as the tab is there.

- `readSettings` treats a missing, non-integer or out-of-range
  `plumbline.git.maxProcesses` as unset, because `settings.json` is user input that
  the manifest schema does not enforce. The same holds for `plumbline.cache.maxSizeMb`
  (an integer from 32 to 4096, default 512, one MB being 1 MiB) and
  `plumbline.cache.maxIdleDays` (an integer of at least 1, default 90): an invalid
  value reads as the default. Both are display settings of `machine` scope, one per
  user and host, as the cache is (cards `cs-7` and `cs-9`).
- The result settings are `plumbline.blame.detectMovedLines` and
  `plumbline.blame.useIgnoreRevsFile`, both on by default; a value that is not a
  boolean reads as on (cards `bl-8`, `bl-9`). The engine reads them at every request,
  and a change under `plumbline.blame` makes the lenses refresh.
- The setting keys in `constants/settings.ts` and the values of the two display choices
  equal those `package.json` contributes. A key that differs would read as unset without
  an error, so a test compares them.
- A log line holds an ISO 8601 time, the duration, the exit code and the error kind,
  and nothing a caller supplies as text. The line of a call that changed a repository also holds the
  command, as the git module gives it, so that the user can see what was run: names and ids are in it, but no
  credentials, and of a message only its length. That of an error
  which a listener threw holds its code or the name of its class, since its message can hold a path.
- A commit message that `codex` writes leaves a line with the name that its settings have for whom it asks, since they can name
  somebody else than its maker. Every character that an address needs becomes `_` in it.
- `lib/lenses/createLenses.ts` makes the blame, the code lenses and `Commit Details` and joins them, since none of them knows the
  others: the blame tells what changes and does not know who hears it. Of a changed repository the shared reads are forgotten
  first, or whoever draws next would show the old answer once more.
- `plumbline.git.maxProcesses` is read once, when the runner is made; its description says that a change needs a
  reload. Every other setting is read at each use.
- `activate` builds the runner, the cache store and the module objects and hands them
  to the lenses; it starts no git. `openCacheStore` opens the disk store in the user
  cache folder when the first file document is shown, just before the git version
  check, so the index loads beside the first git calls; it keeps the memory store
  when the host has no cache folder or the folder cannot be created, and logs one line
  then. In `ExtensionMode.Test` the folder is `PLUMBLINE_TEST_CACHE_DIR`, or the memory
  store when that is unset, so tests never write to the user's cache. The size and idle
  limits are read from the settings at every maintenance pass. Every ended git run becomes one line of
  the `Plumbline` log output channel through `formatRunRecord`.
- In `ExtensionMode.Test` only, `activate` registers `plumbline.test.snapshot`, which
  returns the lens state and the count of git runs for the real-window test, and
  `plumbline.test.paceStreams`, which slows the blame engine's streamed git output to
  slices of `sliceBytes` every `delayMs`, so a window test can see a slow file. `plumbline.test.graph` returns the
  tab of the graph, whose page is loaded from `PLUMBLINE_TEST_GRAPH_FOLDER` when that is set. `plumbline.test.pressReview`
  says to the reviewer what its page would say for a press. The
  published manifest declares none of these commands, and outside a test the engine's runner
  is not wrapped.
- Three settings belong to GitHub (card `gh-10`) and never enter a cache key:
  `plumbline.github.enterpriseHosts` (scope `application`, so that no repository can name a
  server that would get a token), `plumbline.github.sshHostAliases` (scope `machine`) and
  `plumbline.github.accounts` (scope `window`). An entry of another type is left out. An
  Enterprise host no API address can be made from is named to the user in one message, when
  the first file is shown and after a change, once per window for the same entries.
- A change of these settings forgets the tokens and every pull request answer in memory. A
  change of VS Code's own GitHub sign-ins forgets the answers and only which hosts had no
  token.
- `plumbline.github.signIn` ("Sign In to GitHub…") is the only caller that lets VS Code show its
  sign-in dialog; every other read is silent, so no badge appears on the accounts icon. With
  registered Enterprise hosts it asks for the host first. The scope is `repo`, the smallest
  one that reads private repositories; it also allows writing, which only a press on
  `Send to GitHub` in the reviewer uses (card `gh-12`).
- `createPullRequests` joins the GitHub client and the tracer. In `ExtensionMode.Test` it uses
  only the `gh` in `PLUMBLINE_TEST_GH_FOLDER` and the server `PLUMBLINE_TEST_API` names, and no
  sign-in of VS Code; without them it finds no `gh` and a closed port of this machine, so
  a test never reads a stored token or reaches GitHub. A server other than
  `http://127.0.0.1:<port>` counts as none, so that a mistake sends no token elsewhere.
- What a press in the reviewer's page does needs no command. The two buttons in the head of its view are in the manifest,
  which gives them their icons, but not in the command palette: they mean nothing without the view. `plumbline.pullRequest.review`
  ("Review Pull Request…") is there, and the two that go from a comparison to its code alone and back, while one is in front.
- `createUnsentFiles` keeps the ticks, the comments and the form of the reviewer that were not sent, and the reviews of which it is not
  known whether they arrived, below `globalStorageUri`: one file for
  each pull request and account, by a hash, so that its name tells neither. VS Code's own `globalState` would not do, since
  each window writes its whole copy of it and the last one wins. An operation is one line that is added by one call, with
  the end of the line first: a line that was cut, as when the machine stopped, ruins none that follows. A file that cannot be
  read is a failure and not the same as none. The reviewer decides by its lines whether an old one may go, since a name does
  not tell whose it is.
- `plumbline.pullRequest.filters` is an object by the filter's name. VS Code merges objects of
  its scopes by key, so a workspace changes one filter and keeps the user's others (card
  `prv-2`); a list could only be replaced whole. `null` removes a default. A value without a
  list of rules is left out.
- `plumbline.pullRequest.commentSyntax` is an object by the name of the language, merged and removed like the filters.
  A language with a key that is wrong or not known is left out as a whole, since a string that is not told would have its
  marks taken for comments. The log says so once.
- `plumbline.pullRequest.lookUpAutomatically` (on by default). Turned off, no request about the pull
  request of a commit leaves before the user presses `Look Up Pull Request`. The reviewer of pull
  requests asks for what it lists all the same, and pictures of authors have a setting of their own. A change forgets the answers in memory but no token,
  since who asks stays the same.
- A request leaves one log line with its time, duration, status and failure kind, and with the name of the question,
  since several are asked at once and a slow one could not be told from the others. The kind is what the lookup made
  of the answer, as the views tell it: a page of a network that asks for a sign-in comes with status 200 too. The name is one of ours; the
  repository and the number are not in the line. A request for a picture leaves none: nobody waits for it, and a figure stands
  for one that failed.
- Two display settings shape the code lenses (card `len-18`):
  `plumbline.codeLens.enabled` (default `true`; a value that is not a boolean reads as
  on) and `plumbline.codeLens.form` (`recentChangeAndAuthors`, the default, or
  `recentChange`; any other value reads as the default). A change redraws the lenses.
- Whole-file blame has a command and a setting (cards `len-19`, `len-21`):
  `plumbline.fileBlame.toggle` ("Toggle Blame Heatmap") turns it on and off for the
  window, on only from a document with a blame: that of its argument, or the active editor's; `plumbline.fileBlame.style` is
  `bands` (the default) or `bandsAndCommits`, any other value reading as the default. `plumbline.fileBlame.titleWidth` is how many letters
  of a title the column has room for: a whole number within `TITLE_WIDTH`, the bounds and the default that `package.json` has too. A number outside is held at the nearest bound,
  since whoever wrote it wants narrow or wide titles, and what is no number reads as the default. Showing the column of commits, or
  taking it away, changes this setting and nothing else, so a failure to write it is told to the user. `turnWrapOff` is the one place that writes a
  setting of VS Code: `editor.wordWrap` for one language, after the user has pressed for it.
  `plumbline.fileBlame.toggleCommits` ("Toggle Commits in Blame Heatmap") does it in every
  file (card `len-26`). Both are in the menu of the line numbers, the second in the command
  palette only while the first is on in a file. `hideCommits` and `showCommits` are its halves: they are the button at the top right of
  the editor, whose name tells what a press does, since VS Code lets no command have two. Both have one icon: whether the
  column is there is seen beside the code.
- `plumbline.hover.showAuthorPicture` (on by default) gives the author in the hover, in the card of the status bar, in the heatmap,
  in `Commit Details` and beside a commit that is open in the branch graph a place for a picture. Once it is turned off, no image
  server is asked for another picture; one that is on its way may still arrive. `withPictures` joins `author-pictures` to the
  lookups: a view tells once which commits it shows, and whether it shows their authors, and hears of a picture as of a pull
  request. github.com and the registered Enterprise servers alone are asked, and in a window test none.
- `plumbline.commitDetails.pin` ("Pin") and `plumbline.commitDetails.unpin` ("Unpin") are one button at the head of
  `Commit Details` and not in the command palette, since they mean nothing without that view.
- `plumbline.changedFiles.openAll` ("Open Commit") is the button at the head of `Changed Files`. It acts on
  the commit that view shows, not on the cursor line, so it is another command than Open Commit and
  not in the command palette.
- `plumbline.files.viewAsList` ("View as List") and `plumbline.files.viewAsTree` ("View as Tree") are one button at the
  head of `Changed Files`, with the icon of what is shown now, as in Source Control. They write
  `plumbline.files.viewMode` (`tree`, the default, or `list`; any other value reads as the default) into the settings of
  the workspace where these have it, else into those of the user, or the press would change nothing.
- `plumbline.history.openPull`, `openCommit` and `copyCommitId` are the icons of a row in a history, by the
  names their acts have elsewhere, and `plumbline.history.showInGraph` stands in its menu. They need the row, so they are
  not in the command palette.
- `plumbline.pullRequest.reviewLine` takes the pull request of its button in `Commit Details`; without one it
  takes that of the cursor line.
- The views of a line and of its file, and the one for reviewing a pull request, have a container each:
  the first look back at how the code came to be, the second at a change that is proposed.
- One plumb bob is in all three pictures, so that the side bar and the list of extensions are read as one: beside lines of
  code for the first container, on a line that the arrow of a pull request comes to for the reviewer, and alone for the
  extension itself.
- `assets/plumbline.png` is drawn from `scripts/icon/plumbline.svg` by `pnpm run draw:icon` and never changed by hand,
  because the list of extensions takes no SVG. It has 256 pixels a side, twice the least that is asked for, for screens
  with a high resolution.
- One icon, `github` of VS Code's own, stands for every press that opens a page of GitHub in the browser. GitHub asks that nobody alters its
  mark or joins it with something else, so no arrow stands in it: the name of the button says what opens. What tells the state of a pull request keeps the
  icon of that state, though a press on it can open its page.
- The font of our own icons, `scripts/icon/font/plumbline-icons.ttf`, is made from the drawings beside it by `pnpm run draw:icon-font` and never
  changed by hand: the drawing is the one source. The manifest contributes each icon under the name of its drawing, for the
  hover and the bars of VS Code, and the pages load the same font. The names have small letters and dashes alone, since a hover draws no
  other ones.
- `dist/webview` holds only what a page loads, the fonts of the icons and the scripts of both pages, because a page
  may read all of that folder. The build copies the fonts there, that of VS Code's icons from its package, and fails without them;
  `NOTICE.md` names their licences.
- `dist/comments.js` is a bundle of its own. It holds the TypeScript compiler, which alone is many times as large as
  the extension, so that the start of the extension does not read it. Its licence is copied beside it.
- The colors of the three states of a pull request are contributed, so that a theme can change
  them; each stands beside a word, so no state is told by color alone. `plumbline.accent` is contributed for the same reason.
- Three commands open what the hover's links open (card `len-20`), in the `Plumbline`
  category and in the command palette while a file editor is active:
  `plumbline.commit.open` ("Open Commit"), `plumbline.line.openPreviousChange`
  ("Compare with Previous Change") and `plumbline.file.showHistory` ("File History"). Each acts on
  the link's document and line, or on the active editor's cursor line.
- Five more act on the commit of such a line, in the same places: `plumbline.commit.openPatch`
  ("Open Commit as Patch"), `plumbline.commit.copyId`
  ("Copy Commit ID"), `plumbline.commit.showInGraph` ("Show in Graph"),
  `plumbline.file.openAtCommit` ("Open File at This Commit") and
  `plumbline.commit.openOnGithub` ("Open Commit on GitHub"). The command palette cannot know
  whether a line is committed or its repository is on GitHub, so each says why it does nothing.
- `plumbline.commit.openPreviousFiles` ("Open Previous 1,000 Files") and `openNextFiles` ("Open Next 1,000 Files") are buttons at the top right of a comparison that has only
  some files of its commit, each only where there are files on its side. They need the address of that tab, so they are not in the command palette.
  `plumbline.review.openPreviousFiles` and `openNextFiles` do the same for a tab that lacks files of a pull request. Both stand before VS Code's own arrows up and down, which
  lead from change to change: with a place of their own among those they would be read as one with them.
- Seven buttons in title bars answer a press as those of the pages do (`tools/page-kit`): `Refresh` and `Open All Changes` of the reviewer, `Open Commit` above
  `Changed Files`, and the four that open other files of a tab that has only some. Only one of these four runs at a time, or the files of two presses would be open at once. The others are done at once.
  - VS Code draws these bars, and a command has one icon. So each has two more commands, `.running` and `.done`, which stand in its place by a condition
    (`TITLE_ANSWERS`), have its name and are in no command palette. A press on the check does the same as one on the button, and one on what turns does nothing.
  - What turns is an arc in a picture of our own (`assets/turning-light.svg`, `assets/turning-dark.svg`). VS Code 1.151.1 turns an icon of its own (`~spin`)
    with the whole button, so that the ground under the pointer turns as well, and `$(tree-item-loading)`, meant to turn alone, stands still in these bars.
  - A picture cannot take the color of the theme. It has that of the icons in the themes `Dark 2026` and `Light 2026`, and differs a little in others.
  - The arc stands still while VS Code does, as when it opens many files, and goes on turning when the system asks for less movement: a picture learns of neither.
  - Nothing changes before `ANSWER_MS.blink`, but for 100 files and more. VS Code stands still while it opens them, and an icon that is asked for then is
    drawn too late, so the files are opened once the icon turns.
  - After a failure the own icon is back; the views say what failed.
- The status bar has a button for the graph, the last of those on the left: the user looks at the graph all day, and the list
  of the lenses' item is one press more. It is there while a folder of the window is in a repository, which is seen by the
  `.git` on the disk since no git may start yet, and once a file of a repository was opened.
- `plumbline.graph.open` ("Branch Graph") goes to the one tab of the graph in the window, or opens it, whatever
  is in front. The manifest wakes the extension for that tab, so that VS Code can bring it back with its window. Its
  repository is read only once the tab is seen.
- `plumbline.hover.showView` is registered but not in the manifest: only a link of the hover has
  the argument it needs.
- Two commands, both in the `Plumbline` category: `plumbline.blame.fetchMissingObjects`
  ("Fetch Missing Objects and Blame"), shown in the command palette only while the
  active document's blame is deferred, which asks the lenses to fetch and blame it; and
  `plumbline.repository.optimize` ("Optimize Repository"), which writes the commit graph
  with Bloom filters for the active file's repository under a progress notification and
  ends with one message. It asks for the git version before anything else: a git that is
  missing or below the minimum writes nothing to `.git`, and the message says why.
- `plumbline.commitMessage.write` ("Write Commit Message") is a button in the head of Source Control from the beginning, until
  the user chooses `Nobody`, and has a message written for its repository. While it is written, `plumbline.commitMessage.stop` stands in its
  place and ends it. One message is written at a time, so that the second button can mean no other.
  - The box is that of VS Code's own Git extension, by version 1 of its interface. Without that extension nothing is asked.
  - What was in the box goes along as a hint. It is replaced by the message, and undo in the box gives it back. A message
    that is in the box is told by nothing else. A box that was changed meanwhile is left alone, and a notification offers the
    message. So it is when a commit was made,
    something else was staged, all was taken back or files came into conflict meanwhile: the message would tell of changes
    that are not in the next commit.
  - Of how many files only the name was sent, and how many were not sent in full, stands in the log.
  - The text of a notification can have words of a program, so it leaves no link.
- `plumbline.commitMessage.chooseModel` asks who writes, which model and how much it thinks. The names are asked of the program
  at that moment, and the user can write one that it does not tell. The families of models come first and say which model each
  is now; every single model is behind `Specific Version…`, or in the first list when no name tells a family. A family is kept
  by its name alone, so a new model of it is used without a change of the settings, and the log says which model wrote. It is also what the first press on the button does, and
  the message is written right after it. So the first list already says what is sent and to whom.
  After `Nobody` a message says where the button is, since it was not there.
- An API key of Anthropic or OpenAI is asked for in a hidden field by the same command, and is only in the `SecretStorage` of
  VS Code: in no setting, message or log line. It is kept once the server has listed its models for it, so a key that cannot
  do that is not kept. Choosing the same server again offers to use the key, to enter another one or to delete it. When
  the settings name a server and there is no key, as after that, a press on the button asks as if nobody wrote. Whoever goes away then sends nothing.
  - Who writes and the key are read again right before the text leaves, also after the models were listed for a family. When either is another one than at the press, or gone,
    nothing is sent and nothing is said: the user, in this window or another, has just decided so. It holds for the programs too.
  - A key is paid for by use, and the first list says so. There is no usual model, so the user chooses one.
  - The server is not in the settings: whoever could change it would get the key.
- A failure says what can be done about it. It says that nothing was sent only where that is certain: whether a program would
  use an API key or give tools to the model can be known after the text has left.
- The settings under `plumbline.commitMessage`: who writes, the model, the effort and the files whose content is withheld are of
  scope `application`, and the paths of the programs of scope `machine`. No repository can send the changes to somebody else or
  start another program. The instructions and the language are of scope `resource`, since each repository has its own form.
  Nobody is chosen by default (`ask`): the button is there, its first press asks, and nothing is sent before.
- In `ExtensionMode.Test` a program is found only by the path in the settings, so that no test asks a model by the sign-in of
  whoever runs it, and in the place of both servers is an address of this machine where nobody listens.
- The manifest declares `untrustedWorkspaces` as unsupported. A folder received with its
  `.git` can name programs in its git configuration (`filter.<name>.clean`) and hold
  hooks; comparing a saved file and blaming the working tree run them. VS Code's own git
  extension makes the same choice. A user can override the declaration in the settings.
- A background recheck waits until a document with a cached answer has been visible
  for one second (`RECHECK_DELAY_MS`), a policy value chosen without measurement.

## Boundary Exemptions

### `lib/settings/readSettings.ts`, `constants/` and `lib/commands/` — read by the preview

- **Consumers**: `scripts/preview/app/**`
- **Direct import**: `allowed`
- **Reason**: The entry point holds only what VS Code calls, and `activate` starts git. The
  preview takes the setting keys, the command ids and the optimize command from here, since a
  copy would go on working after the product changed.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-extension-settings — settings split

- Display settings and result settings come back as separate objects, invalid
  values of `plumbline.git.maxProcesses` read as unset, and invalid cache limits read
  as their defaults. The setting keys, the watched groups and the display choices match
  the manifest.

### AC-extension-cache — cache store choice

- No file is made before the first open, the memory store serves when there is no
  folder or it cannot be made, and two stores over one folder share entries.

### AC-extension-optimize — Optimize Repository

- A missing git or one below the minimum version starts no git call and shows the reason;
  a supported one writes the commit graph.

### AC-extension-review — what the reviewer is joined to

- The repository in several folders, with a file in front and without one, and that the list stays there; each list its own
  question; the filters of the worktree's folder; no question without a usable git.

### AC-extension-review-filters — the filters of the reviewer

- The filters with a list of rules, or that hide by comments, by name and in order; the defaults of the manifest, and that git
  hides by them the tests and documents of many languages and no product code whose name only looks alike.

### AC-extension-comment-syntax — how the comments of the languages are written

- Every language of the default can be used, and no ending is of two; one that is wrong is left out and its keys are named.

### AC-extension-github-settings — the settings of GitHub

- Lists and tables are read without the entries of another type; an account is found whatever
  the case of its host; the scopes and patterns of the manifest hold.

### AC-extension-github — the sign-in and the connection

- Silent reads and the dialog, the servers VS Code's settings name, the host the command signs
  in to and its messages, the ignored hosts named once, and the closed doors of a test.

### AC-extension-github-events — what makes the lookups start again

- A change of VS Code's GitHub sign-ins, of a setting about GitHub, VS Code's own included,
  and the sign-in command each forget what they may have changed.

### AC-extension-author-pictures — one picture in every view

- The hover, the card of the status bar, `Commit Details` and a piece of it in another page draw the same image of a commit: the figure
  before it comes and when it cannot, then the picture in all of them, for one request and with no address in what they draw, also while the file is behind another tab; it is
  loaded only for the views that show authors, and the tracer hears what it heard without pictures.

### AC-extension-palette — the color of the product in the pages

- The manifest has the strongest shade of the palette as the color of the pages in each kind of theme. The branch and the picked commit of a
  review and the dot on `Pull` and `Push` have it, and no mark takes the color of the focus.

### AC-extension-picture-requests — what is asked for the pictures

- An address that the tracer learnt is asked for and the views are told when the picture is there; only github.com and the hosts of
  the user are asked, none while the user wants no pictures or in a window test; the requests end with the extension.

### AC-extension-gh-sign-in — a sign-in with `gh` in a terminal

- It is noticed at the user's next request and by the sign-in command.

### AC-extension-trust — workspace trust

- The manifest keeps the extension off in an untrusted workspace and says why.

### AC-extension-icons — the pictures of the extension

- Every picture the manifest names is in the package, that of the extension with 256 pixels a side and a transparent
  ground, and the drawing it is made from is not.
- What stops work has the icon that the pages have for it, and what opens a page of GitHub has the mark of GitHub, which
  the extension does not draw anew.
- The two pictures that turn differ in their color alone, and turn as fast as the icons of the pages.

### AC-extension-package — what is released

- `package.json` is private and no script publishes to npm, while changesets still raise the version. The package has the licence and the
  notices, and of the folders only the bundle and the pictures; those of the README, in `assets/page`, are read from the repository.

### AC-extension-title-answer — a button in a title bar that one waits for

- What it shows of a quick end, a slow one, a failure and many files; a press while it turns and one on the check; what the window still holds; one
  page turned at a time.

### AC-extension-icon-font — the font of our own icons

- It is the one that its drawings give, for every icon of the manifest. A filled path, a hole, a line with round ends or around what is
  filled, and an arc are drawn as SVG means them; a drawing with anything else makes no font.

### AC-extension-graph-item — the button of the graph

- Its place, what it opens, and when it is there; which folders are in a repository.

### AC-extension-graph — the graph in the window

- It is offered the repository of the file that was in front last, those of the folders of the window, then every
  other one that a file was opened of, each once. With them comes the first reason why git
  could not tell of one.

### AC-extension-kept-choices — choices that are settings too

- A press is written into the settings of the workspace when these decide it, and else into those of the user. That the
  heatmap could not be changed is told, and logged without the message of the error. Word wrap is turned off for one language, in the settings of the user;
  that it could not be is told and logged in the same way.

### AC-extension-commands — the commands of the lenses

- Each command of the lenses that the manifest, a row, a link or the status bar names is in one table and does what its
  name says; those without an argument drop what VS Code gives.

### AC-extension-lenses — how the blame, the code lenses and `Commit Details` are joined

- `Commit Details` reads the link that a code lens makes for a function; one reading of a commit for all who show it, and another one
  once the repository changed; the commits of the code lenses are looked up together with that of the cursor;
  the code lenses are asked for once when all is drawn again; the lookup for a code lens that comes when nothing else happens;
  the hosts asked again for `Commit Details` and for a piece in another page; the name of the user; the change in the hover read again
  once the repository changed; one drawing for an edit.

### AC-extension-many-documents — the lenses beside thousands of open documents

- 5,000 documents that close, and a user who goes from editor to editor beside them: the list of all documents is asked for a few
  times at most, and what one event costs does not grow with their number. While the history of a function is shown, each refresh of the side
  bar reads that list once, to find the document of the function.

### AC-extension-no-commit — a command that cannot act

- Each command of the palette says why at a line without a commit, in the words of the list of the status bar: no file, no
  repository, no history, a failure, a blame that still runs, a text that has none before it is saved, the empty last line, a line
  that is not committed. `Commit Details` says the
  same, and asks for nothing that the user has done. A history that git could not read is told as that.

### AC-extension-code-lens-pulls — the pull requests of the code lenses

- They are looked up with that of the cursor while the line of their lens is visible, and no more once the document closed.

### AC-extension-function-history — the history of a function

- It is shown as it is found, under the name of the function, and leaves the focus where it is; it stays while the
  cursor is in the function or it is pinned, wherever the cursor stood when it was asked for; its lines
  follow the edits; a function that was deleted or replaced as a whole ends it; a function that is not committed is
  told from one that git could not read.

### AC-extension-commit-details-views — the views of the side bar over a blame

- They follow the cursor and the answers, and stay while a comparison covers the file; the pull request
  commands open, copy and tell when they cannot, and a commit link with another form or an unknown
  document opens nothing.

### AC-extension-commit-message — the button that writes a commit message

- The message in an empty box, in one with a text and in one that was changed meanwhile; a commit that was made meanwhile; taking it back; the button that stops
  it; the repository of the button, or a question; what was not sent; every reason why there is none; the choice of a
  model with its lists, the families before the single models, a name that is in none, and going away; no program of this machine in a test.

### AC-extension-message-keys — the API keys for commit messages

- A key is asked for in a hidden field, kept once its models were listed and not before, used again, replaced and deleted; a
  press without one, two presses at once, and going away after it was entered; another writer, another key or none while git
  reads or the models are listed; a storage that fails; a model without a usual one, and an effort that the server does not tell; it is in no setting,
  message or command; no test reaches a server.

### AC-extension-message-settings — the settings for commit messages

- The defaults of the manifest, mistakes, and which of them a repository can set.

### AC-extension-names — what the manifest and the code call alike

- The views, the conditions with their values, and the kinds of rows and of tabs are the same in both; a name on one side alone
  takes a button away without an error.

### AC-extension-log-record — log line

- A log line carries the time, the duration, the exit code or status and the error kind only. That of a call that
  changed a repository ends with the command, without credentials and without the text of a message.

### AC-extension-review-checkout — the branch of a pull request

- Over real git: something else that is checked out during the fetch; a server that does not answer; a branch of the
  same name that follows another remote; a branch that is made, moved on, or has commits of its own; one by the number
  for a fork; a clone of a
  single branch; changes that go along, that are in the way, and that git had put away; a branch that another worktree
  has; a linked worktree; a
  merge that is not finished and another operation; a remote that does not answer; the way back to a branch and to a commit,
  kept for each worktree; one change that is told for one press.

### AC-extension-unsent-files — the files of what was not sent

- One for each pull request and account, made with the first line; every line of two windows that write at once; a line that
  was cut; a folder that cannot be read; one goes a day after its last line, and not with a line that was cut, or when something waits in it or is written while that
  is decided; all of them are looked through, also those that cannot be read.

## Last Updated

Update with every change to the settings or the log line.
