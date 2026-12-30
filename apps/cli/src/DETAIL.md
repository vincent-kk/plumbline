# cli — Contract

## Requirements

- An answer that no pull request is known is an answer: the program ends with 0, also when git failed at that alone (`git-failed`). It ends
  with 1 when git fails else or what was asked about is not there, and with 2 for words that it does not understand, so that a script can
  tell its own fault from that of the repository. Whoever stops reading, as `head` does, changes none of these.
- With `--offline` neither `gh` nor a request is started.

## API Contracts

- `certainty` tells what an answer is worth, and `why` the reason why there is no better one. Without a sign-in the numbers in the titles of
  commits and merges are still told, as `unconfirmed`.
- Digits behind a colon at the end of a file are always lines. A file that is named so cannot be asked about.
- `pulls` and `landed` answer for 1000 commits at most, in the order asked and the newest of a range first, and say in `isCut` that there are
  more. GitHub allows a number of questions an hour, which a whole history would use up, and `landed` walks once for each commit that is
  not on the line of the branch.
- In a shallow clone git gives every line that is older than its end to the commit at which it was cut off, and a walk stops there. So
  `trace` tells such a commit as `unknown` with `history-cut` and asks nothing about it: its pull request would be told as `confirmed` for
  lines that somebody else wrote. `pulls` and `landed` say in `isShallow` that commits can be missing, or `absent` although the branch has
  them, or told with a merge that came later than they did. `isShallow` is not true for every answer in such a clone, or nobody would heed
  it: a range has to meet the end on one of its sides, a commit has to be `absent`, or the branch has to be cut off before the merge that is
  told. A range can still list a commit of a side branch that is older than an end which both of its sides reach; to tell of that would be
  to warn about almost every range. A commit that is named itself has its own pull request in a shallow clone as well. The program names the
  command that fetches the rest and does not run it.
- Besides github.com, the GitHub Enterprise servers are asked that `gh` is signed in to. The settings of the extension, which name them
  there, are not read here. Any other remote is told as `unsupported-host`, or as `host-undecided` when its address is one of SSH. When
  there is no remote, or the commit is only on paths and addresses that GitHub does not use, `why` is `no-github-remote`. An address on
  another server counts as such when it has not the form `<server>/<owner>/<repository>`. The tracer has one word for this and for
  `unsupported-host`, with a host only for the latter, and the program tells them apart by that: there is no server to sign in to.
- The cache keeps which servers these are. So the next answer needs no `gh` for them, and `--offline` finds what is stored of them. A sign-in
  that ended since then shows as `auth-required` once something has to be asked, for nothing is sent without a token. When the extension
  clears old entries, such a note can go before the answers do; the next run that is not offline makes it again.
- About any other host `gh` is asked in each run that is not offline, since the user may sign in at any time.
- An alias of the SSH configuration, such as `git@work:o/r`, is not resolved: only a setting of the extension says what it stands for.
- A partial clone is not completed: a file is answered for where nothing is missing, and else the program says which command fetches it.
- When `gh` waits, as for the keychain, nobody waits for it longer than ten seconds, or twice that when a remote is on a host that is not
  known yet. The process stays until `gh` has ended: it may be refreshing a stored sign-in and is never stopped.
- The proxy and the certificates of the system are those of Node, which takes them by options of its own (`README.md`). VS Code puts both
  in place for the extension, and nothing does here.
- The command has the whole name of the package, `plumbline-cli`. `plumbline` on npm is a package of somebody else, which `npx plumbline` would
  fetch and start.
- It runs with Node 22.21 and later. Those before have no `--use-env-proxy`, which `README.md` names for whoever is behind a proxy, and
  Node 20 lacks `Promise.withResolvers` besides. The tools are shared with the extension and written with a newer Node, so a check on GitHub
  runs the tests of the program with the oldest one.
- `skills/plumbline-cli/SKILL.md` tells an agent when to use the program and how to read its answers. It goes to npm with the program, where
  `npx skills sync` finds it for a project that depends on it. No agent looks there by itself: the user adds the skill, by that or by
  `npx skills add vincent-kk/plumbline`. The program does not do it when it is installed, for it would change the setup of an agent unasked.
- The bundle has the source of `packages/tools` and no package of somebody else. npm installs those from `dependencies`, and could not
  install the tools, which are private. The build fails when the two do not agree.

## Acceptance Criteria

### AC-cli-arguments — the words of a command

- The options in any place, a reason of one whole sentence for all that is not understood, and every command that `README.md` and the
  skill name.

### AC-cli-place — the file of a command

- A file with and without lines, also with a colon in its name, and a reason for lines that cannot be.

### AC-cli-trace — the pull requests of lines

- The commits of one pull request stand together, each with its lines within the asked ones; lines that are not committed; one request the
  first time and none the next, also offline; no letters that steer a terminal; without a sign-in, and with one that may not see the
  repository, what the local history tells and what to do; a partial clone before and after the file was fetched; an entry for the
  cache also with an ignore file; a reason for a file, a folder or a line that is not there, and for a folder in place of a file; the end of
  a shallow clone, about which nothing is asked, and the first commit of a whole repository, which is no such end.

### AC-cli-pulls — the pull requests of commits

- Ranges and names of all kinds, each commit once, asked in one request; a commit on no remote apart from one without a pull request, and
  from one that git failed for; an open pull request, which is not stored and so asked about again; no more commits than the limit; a reason
  for a word that names no commit, or that git would take for an option; a range that meets the end of a shallow clone on either side, and
  what is not in doubt there; a repository without a remote apart from one on another server.

### AC-cli-landed — the merges of a commit

- The merges with their ids, what is on the line of the branch itself, what the branch does not contain, also when its pull request was
  squashed into it, and a branch that is not there; that `absent`, and a merge before which the branch is cut off, are in doubt in a shallow
  clone, and only there.

### AC-cli-servers — a remote that is not on github.com

- A server that `gh` is signed in to is asked, however the address is written, with one start of `gh`; the next time none, also offline. After
  the sign-in has ended, what is stored is still told. Nothing is sent to a server that `gh` is not signed in to, and offline `gh` is not
  started for it.

### AC-cli-bundle — what npm installs

- The bundle answers as a process of its own with nothing beside it, ends with the same code when nobody reads, and is not made while a package is hidden in it, missing in
  `dependencies` or there for nothing.

## Last Updated

With every change to the commands, to the form of `--json`, to the codes at the end or to what the bundle holds.
