# Development

From a fresh machine to a running extension. Every command runs in the root of the repository.

## The packages

| Folder              | Name                  | What it is                                                                           | Where it goes                         |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------ | ------------------------------------- |
| `apps/vscode`       | `plumbline`           | The extension: what is seen in VS Code, and its manifest                             | The marketplace, and a file on GitHub |
| `apps/cli`          | `plumbline-cli`       | The command-line tool: `plumbline-cli trace`, `pulls` and `landed`                   | npm, once it is released              |
| `packages/tools`    | `@plumbline/tools`    | Access to git, GitHub, the disk and the systems, without an editor                   | Into the bundle of whoever uses it    |
| `packages/features` | `@plumbline/features` | Behaviour that needs no editor: the data of the graph, the changes of a pull request | Into the bundle of whoever uses it    |

What is released is in `apps`, and what only goes into it in `packages`.

A script of the extension runs in its folder by `pnpm run vscode <script>`, and one of the command-line tool by `pnpm run cli <script>`. A path
that you give it is read from there, so give a whole one.
A version that several packages ask for stands once, in the catalog of `pnpm-workspace.yaml`.

`pnpm run bundle` makes the command-line tool too, and `pnpm run plumbline-cli trace README.md:1-20 --offline` starts it. Its bundle holds the tools,
which npm could not install, and no package of somebody else: those stand in its `dependencies`. The build says so when the two do not
agree. Without `--offline` it asks GitHub with your sign-in and fills the cache of your extension.

## What you need

| Tool | Version               | Why this one                                                                                                                            |
| ---- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Node | 24.20.0 or a later 24 | 24.20.0 is the one the checks ran with. The command-line tool runs with 22.21 and later, which GitHub checks                            |
| pnpm | 10.33.0               | Named in `package.json`; it reads `pnpm-workspace.yaml`, which refuses packages younger than seven days                                 |
| git  | 2.50.0 or later       | The extension refuses an older one, because the tests ran with no older one; the tests start real git. On Windows it is Git for Windows |

The extension is developed on macOS, and `pnpm run verify` there checks types, format and lint and runs the unit tests that the change can
break. Run it before you push, since GitHub does none of the first three. GitHub runs only what can go otherwise on another system, which
is the essential unit tests and the tests in a real window, and of these only the ones that the change can break
(`.github/workflows/verify.yml`), on Linux and Windows. On `master` it runs all of them, on macOS too, while the version of the extension
has no tag, which is before a release. A run is to end within ten minutes: `scripts/ci/plan/jobsFor.mjs` says what runs on which machine,
and a system that takes longer gets one more.

`pnpm run test:related` makes that choice for `verify` and for GitHub: the unit tests that import a file which changed since the branch
left `origin/master`, or that open one by its path. `--since=<commit>` compares with another commit. When only documents changed, no test
runs. `pnpm test` runs every one, whatever changed. `scripts/test-scope/leftToDevelopers.ts` names what GitHub leaves out in any case,
before a release too, so that a mistake of the choice there is found by `pnpm test` alone; `PLUMBLINE_TESTS=essential pnpm test` runs the
rest as GitHub does before a release. `gh workflow run verify.yml` starts that by hand, and with `-f every-test=true` all unit tests,
which takes longer than ten minutes. The window tests also use `openssl`, and on Linux they need a virtual display (`xvfb`). The tests
need no GitHub account and no `gh`: they answer themselves from a server of your machine.

## Once

```
npm install --global pnpm@10.33.0
pnpm install --frozen-lockfile
pnpm run verify
```

The tests use two processor cores at most (`vitest.config.ts`), so that a run leaves the machine usable; all of them take about a
quarter of an hour then. `--maxWorkers` changes that for one run.

No test may pass or fail by how fast the machine is. To see that something does not become slow, count what it does, or hold
its time for much against its time for little with `packages/tools/src/__tests__/helpers/growthOf.ts`. To see that something does not wait,
stop the clock with `vi.useFakeTimers()`, or look at the order in which things end. A limit in milliseconds only ends what hangs.

`verify` ends with `VERIFY_OK`. When a test fails, its name and message are also in a new file in
`out/failed-tests/`, where the newest twenty stay; look there for a test that fails only sometimes.
`pnpm run report:failures` prints the newest one, and what failed in the windows of `test:extension`. On GitHub the same text
is in the summary of the job, and the files are kept with the run.

## Every day

| Command                                    | What it does                                                                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run verify`                          | Everything a commit must pass: install, types, format, lint, related tests, bundle                                                                    |
| `pnpm test`                                | Every unit test, whatever changed                                                                                                                     |
| `pnpm test apps/vscode/src/features/blame` | The tests of one folder                                                                                                                               |
| `pnpm run test:related`                    | The tests that the change of this branch can break, with what is not committed                                                                        |
| `pnpm run test:apple-git`                  | The tests with the git of Apple. `PLUMBLINE_TEST_GIT` names the folder of any other; the first line says which one runs                               |
| `pnpm run format`                          | Formats the files; `pnpm run lint` finds what formatting cannot                                                                                       |
| `pnpm run test:extension`                  | The checks in a real VS Code. The first run downloads it. On macOS its windows stay hidden, so they do not take the focus                             |
| `xvfb-run -a pnpm run test:extension`      | The same on Linux                                                                                                                                     |
| F5 in VS Code ("Run Extension")            | Opens a second window with the extension and rebuilds on every change; reload that window to see one                                                  |
| `pnpm run vscode vsce:package`             | Makes `apps/vscode/plumbline.vsix`, one file for every system, since nothing in it is made for one of them                                            |
| `pnpm run cli npm:package`                 | Makes `apps/cli/plumbline-cli.tgz`, the package for npm, from a new bundle. `npm pack` would leave out the `LICENSE`, which is at the top             |
| `pnpm run package`                         | Makes both of these packages                                                                                                                          |
| `pnpm run vscode vsce:publish`             | Publishes this file as it is, so that what was checked is what users get                                                                              |
| `pnpm run vscode draw:icon`                | Draws `apps/vscode/assets/plumbline.png` anew after a change of `apps/vscode/scripts/icon/plumbline.svg`, with the browser of `preview:setup`         |
| `pnpm run vscode draw:pictures`            | Draws `assets/page/` anew from the scenes of the preview, or one with `--only graph`; needs `preview:setup`                                           |
| `pnpm run vscode draw:icon-font`           | Makes the font of our own icons anew after a change of a drawing in `apps/vscode/scripts/icon/font`. A new icon is named in `contributes.icons` first |

`test:extension` keeps all that its windows write in a temporary folder, apart from your own VS Code. It puts every crash
that VS Code recorded into `apps/vscode/out/extension-tests/crashes`, and fails when VS Code itself crashed. It starts nothing in the sandbox of a coding agent, where VS
Code cannot start.

## See the lenses in a browser

The preview shows every state of the lenses with invented data, in VS Code for the Web. It
needs no repository and no GitHub account.

```sh
pnpm run vscode preview:setup   # once: downloads what the table below names, then ends
pnpm run vscode preview         # shows it at http://localhost:47513; Ctrl+C ends it
```

Open the address in your own browser. While something else uses that port, `preview` says so and
prints another address. Ctrl+Alt+S chooses from the short list of what is worth looking at by hand
(`apps/vscode/scripts/preview/app/scenes/toLookAt.ts`), Ctrl+Alt+N and Ctrl+Alt+P go to its next and its previous one, and
`Preferences: Color Theme` changes the theme. Ctrl+Alt+A chooses any scene of the checks; many of
those differ only after the check pressed something. In a scene whose review waits for GitHub, Ctrl+Alt+G lets it arrive. After a
change of the code, `New build. Reload` appears in the status bar; a page in the background
reloads by itself. Start `preview` again after a change of `apps/vscode/scripts/preview/lib`.

`pnpm run vscode preview:check` shows every scene in a browser without a window, checks its text and
writes a picture of each to `apps/vscode/out/preview/screens/`. It also measures the contrast of every hover. `pnpm run vscode check-types:preview` finds a state
that has no scene. Run both after a change of what the lenses show; `verify` runs only the second.
`pnpm run vscode preview:check --width 2200` shows them in a wider window. `pnpm run vscode preview:check --theme "Light 2026"` makes the pictures in another theme and expects the
colors of that one. The few scenes with a theme of their own are left out then.

The graph of the preview can show a real public repository as well. Read one that is cloned on your
machine with `pnpm run vscode collect:graph --source <folder> --remote origin`; only the branches of that
remote and its tags are read, and they stay in `apps/vscode/out/real-graph/`. Then
`pnpm run vscode preview:check --scene "to its end"` scrolls through all its rows and prints the time
between the frames as `GRAPH_FRAMES`. It passes nearly ten thousand rows a second, far more than a hand does;
`pnpm run vscode measure:graph-page` below measures what is seen in use.

`pnpm run vscode scenes:real --repository cli/cli` draws the hover for lines of real public repositories,
chosen by what is special about their commits, such as a merge, a revert, a long message or a
renamed file. It looks for faults, such as a pull request that is both named and denied, and writes
the pictures, the texts and `report.json` to `apps/vscode/out/real-scenes/`. It clones the repositories into a
temporary folder and asks GitHub without a sign-in. GitHub answers sixty such requests an hour, so
the first run may end with fewer scenes; the answers are kept, and a run an hour later goes on from
there. More repositories go after commas, `--each <number>` tells how many lines of each kind, and
`--again` alone draws what is there without a request.

## Measure

The programs in `apps/vscode/scripts/measure/` measure speed, and those in `apps/vscode/scripts/verify/` check the extension against real repositories. Each
begins with a comment on its use, for example `pnpm run vscode measure:pulls --rehearse --way rest-1`.
`--rehearse` stays on your machine; `--real` reads your `gh` sign-in and asks github.com, so run
it only when you mean to. `pnpm run vscode measure:pull-diffs --anonymous --step diffs` compares the
diffs of real pull requests with GitHub's counts and needs no sign-in.

`pnpm run vscode measure:memory` tells whether the memory of a window goes on growing. A hidden window does in fifteen minutes what a
user does in some hours, and what is left after each round is told as growth for a round and for an hour. `MEMORY_OK` is
followed by the most that could grow without being noticed: about a hundred kilobytes a round in the history that is made up,
and half a megabyte in a copy of a large repository of yours, which `--source <folder>` takes. `--only graph` does one part
alone, and `--explain` tells what grew and who holds it. Run it with `--leak 100` and without `--source` once after a change of
the measurement itself: it has to end with `MEMORY_GROWS heap`.

`pnpm run vscode measure:review-questions --rehearse` asks the questions of the pull request reviewer in turn and prints how long each
takes; `--real` asks github.com with your `gh` sign-in, and only reads.

`pnpm run vscode verify:comment-syntax --language Go --folder "$(go env GOROOT)/src"` compares the default of
`plumbline.pullRequest.commentSyntax` with the scanner of the language: no line of code may be told as a comment. It knows
Go, Python, C and C++, Rust and Swift, and needs their tools and a folder of sources. Run it after a change of that setting.

`pnpm run vscode check:github` asks github.com every question of the extension once or a few times, with
your `gh` sign-in, and ends with `CHECK_GITHUB_OK` or `CHECK_GITHUB_FAILED` and what to do next.
The details are in a file in `apps/vscode/out/check-github/`, which holds counts, times and kinds of failures
only. No test runs it; `pnpm run vscode check:github --rehearse right` shows it without GitHub.
With `--pull <address>` it asks only how GitHub gives the files of that pull request, a hundred at a time, from the start
and from the end. It reads and changes nothing.

`pnpm run vscode check:github-send --pull <address>` is the only command that writes to GitHub: it sends a review and marks of
viewed files to an open pull request of yours, by the code of the extension, to see how GitHub answers. Call it from a clone
of that repository, or name one with `--in <folder>`. It says what it would leave and does nothing until `--go` is added. The review stays until you delete it
on the page. `pnpm run vscode check:github-send --rehearse right` shows it without GitHub.

`pnpm run vscode measure:graph-page` scrolls the page of the graph over 94,000 made-up commits at row 50,000, with a
commit open, first alone and then while the graph is read again. It prints the frames that were late and
how long the page took for each kind of message; the second hardly depends on what else the machine does.
To compare it with an earlier commit, unpack that one and name the folder of its extension. What it is made of has to lie in `packages` of
the same checkout, and a commit that has no `apps/vscode` or no `packages/tools` cannot be measured:

```sh
mkdir -p out/measure/before
git archive -o out/measure/before.tar <commit> apps packages tsconfig.base.json
tar -xf out/measure/before.tar -C out/measure/before
pnpm run vscode measure:graph-page --source "$PWD/out/measure/before/apps/vscode"
```

`pnpm run vscode measure:graph-page --repository <folder>` measures instead how that repository opens: when the first rows, their
titles and all rows are drawn, how long rows without a title are seen after a jump, and which calls of git ran. It is only
read, GitHub is made up, and `--source` compares as above. What a window of VS Code adds to that is measured by
`pnpm run test:extension --graph-source <folder>`, which needs a build and opens a window. A busy machine changes these
times by half; to compare two commits, take turns between them with `--only-opening`, which ends each run once all rows came.

`pnpm run vscode measure:opening-files --source <folder>` measures what the extension does when a file is opened, when references change
while files are open, and in very long files. It counts the calls of git as well, which the load of the machine does not
change. To compare two versions, run it by turns in two checkouts.

`pnpm run vscode measure:review-page` uses the page of the reviewer with a made-up pull request of 6,106 files, 1,334 folders and
1,554 commits. It prints for each press, key and message how long it took until it was seen, then the frames of a scroll
through the files and the commits, and ends with `REVIEW_PAGE_OK` when none took longer than 50 ms and no frame longer than
33 ms. `--source <folder>` measures an earlier commit as above, and `--files`, `--folders` and `--commits` another size.

`node scripts/ci/probeSystem.mjs` prints how a system treats the processes, files and paths of git: what a git that is ended in a
hook leaves, whether it outlives what started it, whether an open file can be renamed. GitHub runs it on Linux and Windows for a
push to a branch that begins with `try/probe` (`.github/workflows/probe.yml`).

`node scripts/ci/traceGit.mjs --until large-open pnpm run test:extension` prints which processes of git ran before the first texts
in a real window, when each began and how long it took. A branch that begins with `try/probe-window` runs it on GitHub.

## Versions

A change that a user can notice comes with a file in `.changeset/`, in the same commit. `pnpm run changeset:add` asks how large the
change is and for its text, which is for users: what is other now and why it matters, without names of files or modules.

| Size    | When                                                                         |
| ------- | ---------------------------------------------------------------------------- |
| `major` | Something that users have set, kept or got used to works no longer as before |
| `minor` | Something new                                                                |
| `patch` | A fault is gone                                                              |

`pnpm run changeset:version` takes all of these files, raises the version in `apps/vscode/package.json` by the largest of them and puts the texts
into the `CHANGELOG.md` beside it, which the marketplace shows. A file there names `plumbline` or `plumbline-cli`, whichever changes for
its users, also for a change in `packages`, whose versions never move. Both get the same version, whatever changed. It commits nothing. Commit what it changed as `chore: release <version>`.

`pnpm run release` then says what it would do for that version and what is in the way, such as a change that is not committed. With
`--go` it does it: it makes the package, pushes `master`, waits until the checks of that commit have passed on every system, and makes the tag
and the release on GitHub, with the text of `CHANGELOG.md` and the package. When the checks fail it makes neither. Start it again after
a stop; what is done is not done twice. It uses your sign-in of git and of `gh`.

At the end it says what is left to you:

1. Upload the file that it names on the page of the publisher in the marketplace.
2. Run `pnpm run release:npm`, which makes the package of the command-line tool anew and publishes it. Run it in a terminal of your own: npm
   asks you to confirm in the browser, and an agent cannot wait for that. A version that is on npm cannot be published again.

There is no command here for `changeset publish`, and only the command-line tool goes to npm. The extension does not belong there, since nothing could install it from
there, and neither do the packages in `packages`, which are nothing without a product around them: `"private": true` in their `package.json` keeps them away. The
tool is `plumbline-cli` there and as a command, since `plumbline` belongs to somebody else on npm. The extension keeps the name `plumbline` in its
`package.json`: with another one the marketplace takes it for another extension, and nobody gets an update.

## Marks in the code

A mark such as `gv-6` or `len-20` is the number of a rule in the design documents, which are not in this repository. What
the rule asks for is told beside the mark or in the `DETAIL.md` of the module.

## What is downloaded, and how to remove it

| Place                                  | What                                                                 | Remove                                                                  |
| -------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `node_modules/`, also in each package  | The packages of `pnpm-lock.yaml`                                     | Delete it; `pnpm install --frozen-lockfile` again                       |
| `apps/vscode/.vscode-test/vscode-*`    | VS Code for the window tests, about 940 MB on macOS                  | Delete it; the next `test:extension` downloads it                       |
| `apps/vscode/.vscode-test/web/`        | VS Code for the Web for the preview, about 205 MB                    | `pnpm run vscode preview:clean`                                         |
| Playwright's folder in your user cache | Chromium without a window for `preview:check`, about 220 MB on macOS | `pnpm run vscode preview:clean`; it stays while another project uses it |
| `dist/`, `out/`, also in each package  | The bundle, and what tests and tools write                           | Delete them at any time                                                 |

None of it is in git or in the `.vsix`.
