# Your data

**Plumbline sends no usage data**, and starts the GitHub CLI with its own turned off. What `claude` and `codex` send
about their own use is up to them. Where you turned that off for `claude` by an environment variable, it stays off; what its
settings file says of it is not read.

## What leaves your computer

| Who                                              | What it gets                                                                                                                                                                                                                   | When                                                                                                                                                                                                              | How to stop it                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub, or an Enterprise server that you named   | The owner and name of the repository, ids of commits, and numbers of pull requests, also one that the title of a commit names, which can be that of an issue. Your sign-in goes with each request; without one nothing is sent | For the commits on the screen (of the graph: one that you open or whose menu you open), when `Plumbline Review` comes into sight, and when you press something about a pull request                               | Turn off `plumbline.pullRequest.lookUpAutomatically`. It then asks about a commit only when you press; `Plumbline Review` still asks for its lists |
| The same server, for your review                 | Your verdict, your message, your comments with the paths and lines they are about, the id of the commit you read, and which files you viewed                                                                                   | Only when you press `Send to GitHub`                                                                                                                                                                              | It never goes by itself                                                                                                                            |
| GitHub's image server, or your Enterprise server | The address of an author's picture, which names their account. Plumbline adds no sign-in                                                                                                                                       | For the authors of the line of your cursor, code lenses, lines under the heatmap, and commits that `Commit Details` or the branch graph opens, also with automatic lookups off                                    | Turn off `plumbline.hover.showAuthorPicture`                                                                                                       |
| Anthropic or OpenAI, whichever you chose         | Your changes and more, as told [below](#what-a-commit-message-is-written-from)                                                                                                                                                 | Only when you press `Write Commit Message`. None of it goes along when the models are listed: when you choose who writes, and before a message when you chose a family such as `opus`. An API key goes along then | The button is there from the beginning and the first press asks who writes; nothing goes out before you choose. `Nobody` takes the button away     |

But for what you write in a review yourself, no request to GitHub holds the contents of your files.

Your own `git` talks to your remotes only after you do something:

- You fetch, pull, push, or delete something on a remote. A push sends your commits with their files.
- You start the review of a pull request whose commits you do not have, or switch to its branch.
- You open or do something that needs what a partial clone lacks.

Hooks, filters such as Git LFS, and submodules may then contact servers of their own. A link opens in your browser when
you press it.

## What a commit message is written from

- **When**: only when you press the button. No text of yours is sent before or after.
- **What**:
  - the names of the files that you are about to commit, and their changed lines with up to three lines before and after each
    change;
  - when nothing is staged, every change on the disk, and new files that git does not track yet with all of their lines;
  - the texts of the last ten commits that are no merges, without most of the lines that name a person with an address, such
    as `Co-authored-by`;
  - what you have written in the message box, and your own instructions and language when you have set them.

  What is too long is cut, also a single line after 1,000 characters. The log of Plumbline says of how many files not all was sent.

- **To whom**: the one that you chose.
  - Through its own program and with your sign-in: `claude` sends it to Anthropic and `codex` to OpenAI. A `codex` that is
    set to ask another provider gets nothing. If its settings give OpenAI itself another address, Plumbline cannot see
    that, and the text goes there.
  - With an API key of yours, which is paid for by use: Plumbline sends it to `https://api.anthropic.com` or
    `https://api.openai.com`, and no setting changes these addresses. OpenAI is told not to store the answer; how long each
    of the two keeps what it gets is in its own terms. The key is kept in the secret storage of VS Code, in no setting and
    no log. `Plumbline: Choose the Model for Commit Messages…` also replaces and deletes it.
- **What is held back**: of the files that `plumbline.commitMessage.namesOnly` names, such as `.env`, only the names are sent,
  and passwords and keys of known forms are replaced by `***`. **This does not find every secret.** Look at what you are
  about to commit before you press.
- **What the names do not cover**: `namesOnly` goes by the name of a file. A copy under a name that no
  rule has is sent as any other file. So is a file that git tracks already when you move a named one over it, and a file
  that you moved, changed a lot and staged. When a file that a rule names is missing and nothing is staged, it may have
  been renamed, so only the names of all new files are sent.

## Your sign-in

It comes from the GitHub CLI or from VS Code. Plumbline keeps it in memory only, and sends it to no server but the one it
is for. VS Code is asked for the permission `repo`, which reads and writes your repositories, private ones too. A sign-in
of the GitHub CLI has the permissions that you gave it. Plumbline itself writes to GitHub only when you press
`Send to GitHub`; when your sign-in may not do that, it tells you, and what you wrote is kept. It does not use the variables
`GH_TOKEN` and `GITHUB_TOKEN`.

## The command-line tool

`plumbline` on the command line sends GitHub what the first row above names, for the commits that you ask about and with the sign-in of the
GitHub CLI. It asks an Enterprise server when the GitHub CLI is signed in to it, whatever your settings of VS Code say. With `--offline` it
sends nothing. It reads and fills the same cache as the extension, where it also notes such servers, and keeps nothing else.

## What stays on your disk

- **A cache**, so that a file you open again shows its history at once. It holds ids of commits, line numbers and paths of
  files; of merged pull requests the number, title, repository and time; the name of a branch where a commit was found;
  which Enterprise servers the command-line tool found, each under a hash of its name;
  and the addresses of authors' pictures, each under a hash of the author's mail address, by which somebody who knows a mail
  address can tell that it is there. It is not encrypted, but it lies where only your user account can read. It is in
  `~/Library/Caches/plumbline` on macOS, in `~/.cache/plumbline` on Linux, or below `XDG_CACHE_HOME` when that is set, and in
  `%LOCALAPPDATA%\plumbline` on Windows, where the rights of your own folder protect it. You can delete it at any time.
- **Your reviews**: comments, messages and the files you marked as viewed, in the folder `unsent` of the storage that VS Code
  gives to Plumbline. They are not encrypted, and wait there until you send them, also when you close the window.
  **What you sent or deleted stays in there for a day**, and while something else of that pull request waits. After that
  it goes when you next open `Plumbline Review` in a new window.
- **A log**, in the output channel `Plumbline`. For each operation of the graph, and for a switch to the branch of a pull
  request, it has the git command with names of branches, but not the text of a message. What git said can follow, and
  can quote names and titles. For requests to GitHub
  and other calls of git it has the time, the duration, the result and the kind of question at most. Passwords in addresses
  and secrets of forms that Plumbline knows are masked, others are not. **Read it before you paste it into a bug report.**
- **Your choices**: filters and columns of the graph, with the path of each repository, and the branch that you left for that
  of a pull request, in the storage of VS Code, and an API key for commit messages in its secret storage. Tree or list,
  the style of the heatmap, and who writes commit messages with
  which model are written into your settings when you choose them in a view or a list.
- **For a moment**, while `claude` writes a commit message: the instructions for it, in the temporary folder of your system.

What was committed or stashed, and the commits of pull requests that you reviewed, stay in git's own storage as always, also
after a stash was dropped, until git cleans up.

In a remote window, Plumbline runs on the other machine. The requests about pull requests
and commit messages and those of git leave from there. A sign-in of VS Code and your API key for commit messages are
handed to Plumbline there, and the cache, your reviews and the log are there too. The pictures of authors are loaded by that
machine too.
