<p align="center">
  <img src="packages/vscode/assets/plumbline.png" alt="" width="144">
</p>

<h1 align="center">Plumbline</h1>

<p align="center">
  See who changed a line, when and why, work in the branch graph,<br>
  and review pull requests without leaving VS Code.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=vincent-kkelvin.plumbline">Install it from the Visual Studio Marketplace</a>
</p>

<p align="center">
  For macOS, Linux and Windows. It needs <a href="#begin">git 2.50.0 or later</a>.
</p>

![A file colored by the age of its lines, with the author of a line at its end; beside it the commit of that line and the history of the file](assets/page/overview.png)

You read code that somebody else wrote, or that you wrote a year ago. Why is this line here? The answer is in a commit, in
a pull request and in the talk about it, and each is somewhere else. Plumbline brings them to the line.

- **At the line**: the author, the age and the title of the last commit, and the pull request that brought it.
- **Over a file**: a heatmap that shows which code is new and which has stood for years.
- **In a graph**: all branches, tags and stashes, with the everyday work of git in reach.
- **In a review**: the files of a pull request beside your editor, with comments, filters and what you have read.
- **In Source Control**: a commit message written from your changes, when you ask for one.

## At the line

![The end of a line with its author, and the hover with the message and the pull request](assets/page/line.png)

The last commit stands at the end of the line your cursor is on. Rest the pointer there for the message, the pull request, and
links to the commit, the file as it was, and the change before. In a comparison both sides tell it, so you see whose line a change
takes away. A line that you have not committed says so. Above each function stand its latest change and its
authors.

The side bar goes further. `Commit Details` tells about the commit of the line, `Changed Files` lists what else it changed, and
`File History` and `Line History` lead back through earlier changes.

## Over a file

![A file with the heatmap and the column of commits](assets/page/heatmap.png)

`Toggle Blame Heatmap`, in the menu of the line numbers, colors every line by its age. It stays on from file to file until you turn
it off. The button at the top right adds a column with the age, the author's picture and the title of each commit.

## The branch graph

![The branch graph with a commit opened](assets/page/graph.png)

`Graph` in the status bar opens a tab with all branches, tags and stashes. Fetch, pull, push, switch, merge, rebase,
cherry-pick, revert, reset and stash from there. Pick several commits to squash them, or drag one to move it; a button takes
the last squash or move back, until the branch moves on or the window closes. `Show in Graph` leads there from a line, a hover or a history.

The graph runs your own `git` and repeats what it says. It asks first, except for a fetch, a switch to a local branch, taking
back a squash or a move, `Pull` and `Push` of its bar when there is nothing to choose, and a switch to the remote branch that you are on
already, which pulls. A push cannot be taken back.
[What the graph leaves to git](docs/graph-and-git.md) tells what can be lost, as in a terminal.

## Review a pull request

![Plumbline Review with the files of a pull request, and a comparison beside it](assets/page/review.png)

`Plumbline Review` lists the pull requests that wait for you, your own, and all. Open one to go through it file by file, or
commit by commit. It needs your sign-in to GitHub, which comes from the GitHub CLI or from VS Code.

- Hide tests, documents, and files in which only comments changed.
- Mark files and folders as viewed. GitHub learns of it when you send your review.
- Write comments beside the code. Nothing goes out before you press `Send to GitHub`.
- Press `<!>` to compare the code alone, without its comments. It stays so from file to file until you press it again.
- Switch to the branch of the pull request to run it, and come back with one press.
- `Open All Changes` puts the files into one tab, 1,000 at a time; the arrows at its top right lead on.

## Write a commit message

`Write Commit Message`, at the head of Source Control, has a message written by Claude or Codex, with the program that you are
signed in to or with an API key of your own. The first press asks who writes, and nothing goes out before you choose; `Nobody`
takes the button away. The message goes into the box; the commit stays yours to make.
[What is sent, and what is held back](docs/your-data.md#what-a-commit-message-is-written-from).

## Begin

You need:

- VS Code 1.151.1 or later, on macOS, Linux or Windows.
- git 2.50.0 or later. `git --version` tells which one you have.
  - On macOS, the one of Apple's developer tools will do when it is as new; `brew install git` brings a newer one.
  - On Windows, take [Git for Windows](https://gitforwindows.org). The git of Cygwin, MSYS2 or WSL will not do there.
  - On Linux, an older distribution can bring an older one.
- A folder that you have marked as trusted, since git can start programs that a repository names.

Search for `Plumbline` in the extensions of VS Code and install it. Then:

1. Open a file of a git repository and put the cursor on a line. The author and the age appear at its end.
2. For pull requests, sign in to GitHub. If the GitHub CLI is signed in, nothing is left to do. Otherwise run
   `Plumbline: Sign In to GitHub…`.
3. Press `Graph` in the status bar, or the icon of `Plumbline Review` in the activity bar.

For GitHub Enterprise, name your server in `plumbline.github.enterpriseHosts`, and to sign in with VS Code also in its setting
`github-enterprise.uri`. If histories take long in a large repository, run `Plumbline: Optimize Repository` once: it writes
an index into the `.git` folder and changes no commit.

## Commands

They are in the command palette, under `Plumbline`. Those about a line or a file are there while a file is open, and
`Compare Code Only, Without Comments` while a comparison is.

| Command                                 | What it does                                                        |
| --------------------------------------- | ------------------------------------------------------------------- |
| `Branch Graph`                          | Opens the graph of the repository                                   |
| `Show in Graph`                         | Goes to the commit of the line in the graph                         |
| `Toggle Blame Heatmap`                  | Colors the lines of every file by their age, or stops it            |
| `File History`                          | Lists the commits that changed the file                             |
| `Compare with Previous Change`          | Shows what the last commit changed at the line                      |
| `Open Commit`                           | Opens the files that the commit changed in one tab, 1,000 at a time |
| `Review Pull Request…`                  | Asks for a number or an address, and opens the review               |
| `Compare Code Only, Without Comments`   | Leaves the comments of the code out of the comparisons              |
| `Write Commit Message`                  | Writes a message from your changes into the box of Source Control   |
| `Choose the Model for Commit Messages…` | Chooses who writes, and with which model                            |
| `Sign In to GitHub…`                    | Signs in for pull requests                                          |

## Settings

Search for `plumbline` in the settings of VS Code. The ones you may want first:

| Setting                                     | Default        | What it does                                                                                                                                               |
| ------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plumbline.codeLens.enabled`                | on             | Shows who changed a function, a class or a type last, and when, above it                                                                                   |
| `plumbline.fileBlame.style`                 | `bands`        | `bandsAndCommits` shows the age, the author's picture and the title of each commit left of the code with the heatmap                                       |
| `plumbline.fileBlame.titleWidth`            | 32             | How many letters of a commit's title have room beside the code, from 20 to 80. Wider titles move the code further to the right                             |
| `plumbline.files.viewMode`                  | `tree`         | `list` shows changed files one below the other                                                                                                             |
| `plumbline.blame.useIgnoreRevsFile`         | on             | Passes over the commits listed in `.git-blame-ignore-revs`, such as those that only formatted                                                              |
| `plumbline.pullRequest.lookUpAutomatically` | on             | Asks GitHub for the pull requests of the commits you look at. Off, it asks about a commit only when you press; `Plumbline Review` still asks for its lists |
| `plumbline.pullRequest.filters`             | three filters  | The filters above the files of a pull request; add your own by name                                                                                        |
| `plumbline.pullRequest.commentSyntax`       | nine languages | How comments are written in each language; add yours by name                                                                                               |
| `plumbline.hover.showAuthorPicture`         | on             | Shows the pictures of authors, from GitHub or your Enterprise server                                                                                       |
| `plumbline.commitMessage.model`             | the usual one  | The model that writes: `opus` or `astra` is always the newest one, `opus-5.5` that version                                                                 |
| `plumbline.commitMessage.namesOnly`         | a list         | Files of which only the name is sent for a commit message, such as `.env`                                                                                  |
| `plumbline.cache.maxSizeMb`                 | 512            | About how much disk space, in MB, the cache may take                                                                                                       |

The color `plumbline.accent`, in `workbench.colorCustomizations`, marks where you are in a review, and that there is something
to pull or push in the graph.

## Your data

**Plumbline sends no usage data.** This is what leaves your computer:

- GitHub, or the Enterprise server that you named, is asked for the pull requests of the commits on your screen, by itself and
  with your own sign-in; of the graph, only for a commit that you open or whose menu you open. It gets the name of the repository,
  ids of commits and numbers of pull requests, but no code. Turn off `plumbline.pullRequest.lookUpAutomatically`, and it is asked
  about a commit only when you press. Pictures of authors are loaded without your sign-in.
- Your review goes there when you press `Send to GitHub`.
- Your changes with the lines around them, new files, the texts of the last ten commits and what stands in the message box go
  to Anthropic or OpenAI, whichever you chose, only when you press `Write Commit Message`. Look at what you are about to commit first:
  known forms of passwords and keys are held back, but not every secret is found.
- Your own `git` talks to your remotes when you fetch, pull, push or delete something there, when you switch to the branch of a pull
  request, and when something that you open needs commits or files that you lack.

[Your data](docs/your-data.md) tells of each request, how to stop it, and what stays on your disk.

## What it cannot do

- The tests run on Macs with processors of Apple and of Intel, and on Linux and Windows with x64. Nothing in it is made for one
  processor, so others should do as well. Alpine Linux was not tried.
- In a remote window, over SSH, in WSL or in a container, it runs on the other machine and needs git there. None of these was tried on Linux
  or Windows yet. It does not work in VS Code in a browser.
- On Windows, open a repository of WSL in a window of WSL, and not by its path `\\wsl$`. A folder of the network will most likely not
  work, not even as a drive with a letter. Paths of more than 260 letters were not tried. When you stop an operation of the graph by force, a program that a hook had started can go on. And the
  programs `claude` and `codex` are found as npm, pnpm or their own installers put them there, but not behind a script of your own.
- Pull requests come from GitHub and GitHub Enterprise only. The history and the graph work with any remote.
- A pull request marked `Unconfirmed` was found in the local history, or what GitHub said of it does not settle that it
  brought the commit.
- In a review you can comment on the new side of `All changes`, on changed lines and the three beside them. To answer a
  conversation, open it on GitHub.
- Comments are told from code in TypeScript, JavaScript, Go, Java, Kotlin, Rust, C, C++, C#, Swift, Dart and Python, in files
  of up to 1 MB. In other files, and in those it cannot judge for sure, every change looks alike.
- A file whose lines wrap, as Markdown does by default, has the colors of the heatmap without the column of commits.
- In a partial clone, one made with `--filter`, the blame of a file waits until you press, because git would have to
  download files for it, and the history of a line or a function does not show while git lacks the files it is made from. A shallow clone has no history before its cut, and Plumbline says where that is.
- `File History` lists the newest 200 commits, and `Line History` the newest 50 changes.

## Questions and faults

Write to the [issues of the repository](https://github.com/vincent-kk/plumbline/issues). The output channel `Plumbline` holds a log;
read it before you paste it, since names of branches and titles can stand in it. If you find a weakness that somebody could misuse,
[report it in private](https://github.com/vincent-kk/plumbline/security/advisories/new) instead.

What is new stands in the [changelog](packages/vscode/CHANGELOG.md). To build, test and run Plumbline from its source, read
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The icons and the TypeScript compiler are the work of others; see [NOTICE.md](packages/vscode/NOTICE.md), which comes with
the extension.
