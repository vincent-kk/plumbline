# Development

From a fresh machine to a running extension. Every command runs in the root of the repository.

## What you need

| Tool | Version               | Why this one                                                                                                                            |
| ---- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Node | 24.20.0 or a later 24 | 24.20.0 is the one the checks ran with; other major versions are untested                                                               |
| pnpm | 10.33.0               | Named in `package.json`; it reads `pnpm-workspace.yaml`, which refuses packages younger than seven days                                 |
| git  | 2.50.0 or later       | The extension refuses an older one, because the tests ran with no older one; the tests start real git. On Windows it is Git for Windows |

The extension is developed on macOS, and `pnpm run verify` there runs every unit test. Run it before you push: GitHub runs only what can go
otherwise on another system, which is the essential unit tests and the tests in a real window (`.github/workflows/verify.yml`). A
pull request has them on Linux and Windows, and `master` on macOS too. `scripts/test-scope/leftToDevelopers.ts` names what is left out;
`PLUMBLINE_TESTS=essential pnpm test` runs the rest as GitHub does, and `gh workflow run verify.yml -f every-test=true` runs all of them there.
When only documents changed, GitHub checks their format and nothing else. The window tests also use `openssl`, and on Linux they need a virtual display (`xvfb`). The tests need no GitHub account and no `gh`: they
answer themselves from a server of your machine.

## Once

```
npm install --global pnpm@10.33.0
pnpm install --frozen-lockfile
pnpm run verify
```

The tests use two processor cores at most (`vitest.config.ts`), so that a run leaves the machine usable; all of them take about a
quarter of an hour then. `--maxWorkers` changes that for one run.

No test may pass or fail by how fast the machine is. To see that something does not become slow, count what it does, or hold
its time for much against its time for little with `src/__tests__/helpers/growthOf.ts`. To see that something does not wait,
stop the clock with `vi.useFakeTimers()`, or look at the order in which things end. A limit in milliseconds only ends what hangs.

`verify` ends with `VERIFY_OK`. When a test fails, its name and message are also in a new file in
`out/failed-tests/`, where the newest twenty stay; look there for a test that fails only sometimes.
`pnpm run report:failures` prints the newest one, and what failed in the windows of `test:extension`. On GitHub the same text
is in the summary of the job, and the files are kept with the run.

## Every day

| Command                               | What it does                                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run verify`                     | Everything a commit must pass: install, types, format, lint, tests, bundle                                                                |
| `pnpm test src/apps/blame`            | The tests of one folder                                                                                                                   |
| `pnpm run test:apple-git`             | The tests with the git of Apple. `PLUMBLINE_TEST_GIT` names the folder of any other; the first line says which one runs                   |
| `pnpm run format`                     | Formats the files; `pnpm run lint` finds what formatting cannot                                                                           |
| `pnpm run test:extension`             | The checks in a real VS Code. The first run downloads it. On macOS its windows stay hidden, so they do not take the focus                 |
| `xvfb-run -a pnpm run test:extension` | The same on Linux                                                                                                                         |
| F5 in VS Code ("Run Extension")       | Opens a second window with the extension and rebuilds on every change; reload that window to see one                                      |
| `pnpm run vsce:package`               | Makes `plumbline.vsix`, one file for every system, since nothing in it is made for one of them                                            |
| `pnpm run vsce:publish`               | Publishes this file as it is, so that what was checked is what users get                                                                  |
| `pnpm run draw:icon`                  | Draws `assets/plumbline.png` anew after a change of `scripts/icon/plumbline.svg`, with the browser of `preview:setup`                     |
| `pnpm run draw:pictures`              | Draws `assets/page/` anew from the scenes of the preview, or one with `--only graph`; needs `preview:setup`                               |
| `pnpm run draw:icon-font`             | Makes the font of our own icons anew after a change of a drawing in `scripts/icon/font`. A new icon is named in `contributes.icons` first |

`test:extension` keeps all that its windows write in a temporary folder, apart from your own VS Code. It puts every crash
that VS Code recorded into `out/extension-tests/crashes`, and fails when VS Code itself crashed. It starts nothing in the sandbox of a coding agent, where VS
Code cannot start.

## See the lenses in a browser

The preview shows every state of the lenses with invented data, in VS Code for the Web. It
needs no repository and no GitHub account.

```sh
pnpm run preview:setup   # once: downloads what the table below names, then ends
pnpm run preview         # shows it at http://localhost:47513; Ctrl+C ends it
```

Open the address in your own browser. While something else uses that port, `preview` says so and
prints another address. Ctrl+Alt+S chooses from the short list of what is worth looking at by hand
(`scripts/preview/app/scenes/toLookAt.ts`), Ctrl+Alt+N and Ctrl+Alt+P go to its next and its previous one, and
`Preferences: Color Theme` changes the theme. Ctrl+Alt+A chooses any scene of the checks; many of
those differ only after the check pressed something. In a scene whose review waits for GitHub, Ctrl+Alt+G lets it arrive. After a
change of the code, `New build. Reload` appears in the status bar; a page in the background
reloads by itself. Start `preview` again after a change of `scripts/preview/lib`.

`pnpm run preview:check` shows every scene in a browser without a window, checks its text and
writes a picture of each to `out/preview/screens/`. It also measures the contrast of every hover. `pnpm run check-types:preview` finds a state
that has no scene. Run both after a change of what the lenses show; `verify` runs only the second.
`pnpm run preview:check --width 2200` shows them in a wider window. `pnpm run preview:check --theme "Light 2026"` makes the pictures in another theme and expects the
colors of that one. The few scenes with a theme of their own are left out then.

The graph of the preview can show a real public repository as well. Read one that is cloned on your
machine with `pnpm run collect:graph --source <folder> --remote origin`; only the branches of that
remote and its tags are read, and they stay in `out/real-graph/`. Then
`pnpm run preview:check --scene "to its end"` scrolls through all its rows and prints the time
between the frames as `GRAPH_FRAMES`. It passes nearly ten thousand rows a second, far more than a hand does;
`pnpm run measure:graph-page` below measures what is seen in use.

`pnpm run scenes:real --repository cli/cli` draws the hover for lines of real public repositories,
chosen by what is special about their commits, such as a merge, a revert, a long message or a
renamed file. It looks for faults, such as a pull request that is both named and denied, and writes
the pictures, the texts and `report.json` to `out/real-scenes/`. It clones the repositories into a
temporary folder and asks GitHub without a sign-in. GitHub answers sixty such requests an hour, so
the first run may end with fewer scenes; the answers are kept, and a run an hour later goes on from
there. More repositories go after commas, `--each <number>` tells how many lines of each kind, and
`--again` alone draws what is there without a request.

## Measure

The programs in `scripts/measure/` measure speed, and those in `scripts/verify/` check the extension against real repositories. Each
begins with a comment on its use, for example `pnpm run measure:pulls --rehearse --way rest-1`.
`--rehearse` stays on your machine; `--real` reads your `gh` sign-in and asks github.com, so run
it only when you mean to. `pnpm run measure:pull-diffs --anonymous --step diffs` compares the
diffs of real pull requests with GitHub's counts and needs no sign-in.

`pnpm run measure:memory` tells whether the memory of a window goes on growing. A hidden window does in fifteen minutes what a
user does in some hours, and what is left after each round is told as growth for a round and for an hour. `MEMORY_OK` is
followed by the most that could grow without being noticed: about a hundred kilobytes a round in the history that is made up,
and half a megabyte in a copy of a large repository of yours, which `--source <folder>` takes. `--only graph` does one part
alone, and `--explain` tells what grew and who holds it. Run it with `--leak 100` and without `--source` once after a change of
the measurement itself: it has to end with `MEMORY_GROWS heap`.

`pnpm run measure:review-questions --rehearse` asks the questions of the pull request reviewer in turn and prints how long each
takes; `--real` asks github.com with your `gh` sign-in, and only reads.

`pnpm run verify:comment-syntax --language Go --folder "$(go env GOROOT)/src"` compares the default of
`plumbline.pullRequest.commentSyntax` with the scanner of the language: no line of code may be told as a comment. It knows
Go, Python, C and C++, Rust and Swift, and needs their tools and a folder of sources. Run it after a change of that setting.

`pnpm run check:github` asks github.com every question of the extension once or a few times, with
your `gh` sign-in, and ends with `CHECK_GITHUB_OK` or `CHECK_GITHUB_FAILED` and what to do next.
The details are in a file in `out/check-github/`, which holds counts, times and kinds of failures
only. No test runs it; `pnpm run check:github --rehearse right` shows it without GitHub.
With `--pull <address>` it asks only how GitHub gives the files of that pull request, a hundred at a time, from the start
and from the end. It reads and changes nothing.

`pnpm run check:github-send --pull <address>` is the only command that writes to GitHub: it sends a review and marks of
viewed files to an open pull request of yours, by the code of the extension, to see how GitHub answers. Call it from a clone
of that repository, or name one with `--in <folder>`. It says what it would leave and does nothing until `--go` is added. The review stays until you delete it
on the page. `pnpm run check:github-send --rehearse right` shows it without GitHub.

`pnpm run measure:graph-page` scrolls the page of the graph over 94,000 made-up commits at row 50,000, with a
commit open, first alone and then while the graph is read again. It prints the frames that were late and
how long the page took for each kind of message; the second hardly depends on what else the machine does.
To compare it with an earlier commit, unpack that one and name its folder:

```sh
mkdir -p out/measure/before
git archive -o out/measure/before.tar <commit> src tsconfig.json
tar -xf out/measure/before.tar -C out/measure/before
pnpm run measure:graph-page --source out/measure/before
```

`pnpm run measure:graph-page --repository <folder>` measures instead how that repository opens: when the first rows, their
titles and all rows are drawn, how long rows without a title are seen after a jump, and which calls of git ran. It is only
read, GitHub is made up, and `--source` compares as above. What a window of VS Code adds to that is measured by
`pnpm run test:extension --graph-source <folder>`, which needs a build and opens a window. A busy machine changes these
times by half; to compare two commits, take turns between them with `--only-opening`, which ends each run once all rows came.

`pnpm run measure:opening-files --source <folder>` measures what the extension does when a file is opened, when references change
while files are open, and in very long files. It counts the calls of git as well, which the load of the machine does not
change. To compare two versions, run it by turns in two checkouts.

`pnpm run measure:review-page` uses the page of the reviewer with a made-up pull request of 6,106 files, 1,334 folders and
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

`pnpm run changeset:version` takes all of these files, raises the version in `package.json` by the largest of them and puts the texts
into `CHANGELOG.md`, which the marketplace shows. It commits nothing. Commit what it changed as `chore: release <version>`.

`pnpm run release` then says what it would do for that version and what is in the way, such as a change that is not committed. With
`--go` it does it: it makes the package, pushes `master`, waits until the checks of that commit have passed on every system, and makes the tag
and the release on GitHub, with the text of `CHANGELOG.md` and the package. When the checks fail it makes neither. Start it again after
a stop; what is done is not done twice. It uses your sign-in of git and of `gh`.

At the end it names the file for the marketplace, which is uploaded by hand on the page of the publisher.

There is no command here for `changeset publish`. It would put the extension on npm, where it does not belong, as soon as `"private": true` were missing in
`package.json`. With it, it makes a tag and sends nothing.

## Marks in the code

A mark such as `gv-6` or `len-20` is the number of a rule in the design documents, which are not in this repository. What
the rule asks for is told beside the mark or in the `DETAIL.md` of the module.

## What is downloaded, and how to remove it

| Place                                  | What                                                                 | Remove                                                           |
| -------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `node_modules/`                        | The packages of `pnpm-lock.yaml`                                     | Delete it; `pnpm install --frozen-lockfile` again                |
| `.vscode-test/vscode-*`                | VS Code for the window tests, about 940 MB on macOS                  | Delete it; the next `test:extension` downloads it                |
| `.vscode-test/web/`                    | VS Code for the Web for the preview, about 205 MB                    | `pnpm run preview:clean`                                         |
| Playwright's folder in your user cache | Chromium without a window for `preview:check`, about 220 MB on macOS | `pnpm run preview:clean`; it stays while another project uses it |
| `dist/`, `out/`                        | The bundle, and what tests and tools write                           | Delete them at any time                                          |

None of it is in git or in the `.vsix`.
