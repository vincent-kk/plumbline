# pr-trace — Contract

## Requirements

The requirements are the cards `prt-1` to `prt-13`.
This document records the decisions of this module and the acceptance
groups the tests bind.

## API Contracts

- No local answer is confirmed, and `LocalAnswer` has no place for a grade. A `(#N)` that
  GitHub committed names a pull request of the repository it was merged in, and a commit
  can have come from another one: from the upstream of a fork, or into a private copy,
  which GitHub does not even call a fork. Only GitHub's answer tells.
- `createLocalRules` applies card `prt-2`. It announces each commit's answer as soon as it
  is known, because one search for merges can take most of a second in a large repository.
  A commit the rules cannot answer is announced with `undefined`.
- A title number outside 1 to 999,999,999 is not a pull request number.
- The owner of a merge title is compared without regard to case, as GitHub does.
- The owner check needs the repository that is asked. While the remote is undecided there
  is none, and an inner merge counts unchecked; such an answer is not stored.
- A commit the base does not contain is off the chain too: its own merge title is checked
  for the owner, and no merge is found for it.
- The number of the outermost merge is taken without an owner check, because that merge is on the base's own chain.
- The first-parent chain is remembered for the two bases a worktree used last, since pushed
  and unpushed commits of one screen have different ones. A listing ends when the last who
  waits for it gives up, and is not kept then. A search for merges reads
  every commit between the commit and the base; at most two run at once for one
  `createLocalRules`.
- `placeCommits` chooses the remote for each commit among those that contain it. A fork and
  its upstream number their pull requests apart, so a commit merged inside the fork must not
  be asked of the upstream. Two remotes that name one repository count as one.
- A commit that only a remote on another host contains is not asked about, and neither is one
  that no remote contains; each has its own reason.
- Without any remote-tracking reference, as in the worktree of a bare clone, nothing tells
  what was pushed. All commits then go to the choice `chooseRemote` makes from the addresses
  alone, which is also the one for a commit the user asks about. "No pull request" from such a
  remote is not certain, because another remote may be the right one.
- `rev-list <commits> --not <references>` is only the quick way to ask what references
  contain. git walks by commit time and stops early, so it can call a commit outside that
  is inside, when the clock of the machine that made it ran ahead. Every commit it calls
  outside is asked again without that shortcut, or a pushed commit would never be looked up.
- `createReach` asks again for the remote-tracking references with one walk of all they
  contain, which ends once every commit was met. `for-each-ref --contains` would take one
  call per commit, and in a repository without a commit-graph its time grows with the
  number of references: 3 s for 10,000 of them. The walk took 0.7 s for 94,379 commits; a
  repository with millions was not measured. So the answers are remembered until the
  references change, for all worktrees of a repository together, since they share them.
- The traces, the mail addresses, the answers of `createReach` and the commits that failed alone are each a
  `createCommitMemory` of the `repo` module, which keeps the commits used last. A commit that a view shows or lists and one that a job works on are
  never lost, or a number would go from the screen while nothing changed. One that was lost is traced again when a view shows it,
  from the store as a rule and without a request. An answer that is never stored, such as an open pull request, is asked for again.
  What the user asked for on a commit that is on no remote is gone until the user asks again.
- An id the repository does not have fails the call for all the ids asked with it, and so
  does a reference whose history lacks a commit once a commit seems to be outside. Blame names
  no such id, and only a damaged repository has such a reference.
- `findBases` gives each commit the first base of card `prt-5` that contains it, and asks
  again with `merge-base --is-ancestor`, commit by commit. It asks about four of them at once, since a repository has six places for
  calls and what the user presses needs one, and about a commit that two names lead to once. A commit no base contains gets the last base there is;
  the title rules still apply to it. Without any base, as on an unborn branch, a commit is
  in no group.
- The base's default branch comes only from an answer of GitHub that was asked for a commit.
- `choosePull` applies card `prt-13` to an answer of GitHub. When pages were left unread, an
  earlier merge may be among them: the earliest merged one read is then not certain, which
  makes it unconfirmed and kept in memory only, and an answer without a merged one is a
  failure, never "open" or "no pull request".
- `createPullsLookup` sends commits as card `prt-6` says. Where singles end and batches begin
  depends on the kind of the host: github.com was measured and Enterprise was not. A failed batch is halved from its
  own length, down to one commit. A commit that fails alone is left without an answer and the
  lookup goes on, or one bad commit would cost all later ones theirs; two in a row look like a
  host that is down and stop it. Finding a bad commit says nothing about the size, so the
  lookup returns to the size it had. When every commit of the failed batch was answered in
  smaller ones, the batch was too heavy, and the smaller size is kept for the host. On
  github.com never fewer than five are kept: one passing failure of a small batch looks the
  same, and would send every later commit alone, one after another. An Enterprise host may be
  too slow even for five.
  The size never grows again in a session: when it may is left to the measurement on
  github.com. A refusal, a limit and a cancellation are not halved, since a smaller batch
  would meet them too. A commit that failed alone goes last in later lookups, or two such
  neighbours would hide every commit after them for good.
- `createPullTracer` answers from memory and works in jobs. A view, such as one editor, says
  which commits it shows; each change starts one job for the commits that are neither
  answered nor in a job, and ends the jobs nobody waits for. An answer that came is kept and
  stored even when its commit has left the screen, and a request on its way is answered, unless the
  server is so slow that `github` ends it: the server does its work all the same, and a cursor that goes down line by line would else ask about
  each of them and learn none. Once nobody waits, only what has not left is ended, and no further
  request follows, not even for the numbers in a title. A commit that is
  shown again meanwhile waits for the answer that comes. A job the user asked for is never ended by
  scrolling. When another job is already asking GitHub about its commit, it waits for that
  answer instead of sending a second request, and asks itself only if that job is ended. A job
  that is ended gives up its commits at once: another view may show them in the same moment,
  and would else leave them to a request nobody answers.
- The user's request places its commit again, because an address changed by `remote set-url`
  shows in no reference. A commit no remote contains goes to the remote the addresses name for
  that one request only: after a failure it is not asked again by itself, or scrolling would
  send what only the user may send.
- Local rules and GitHub's lookup of one job run at the same time. No local answer is
  confirmed, so every commit is asked anyway, and waiting for a search of merges would only
  delay the answer. A commit that is settled earlier, by the store or because nobody is asked
  about it, stops showing the lookup at once, not with the last commit of its job. The local
  number stays beside GitHub's as the second number of card
  `prt-4`. For a commit whose number comes from the store, a stored local answer gives it.
- When GitHub's answer is stored before the local rules have ended for the commit, that is stored beside it, and so is
  their end when they find no number. A search that was cut, by a change of the references, `forget` or the end of the
  window, is begun again when a view shows the commit, without a request and without showing a lookup, or the second
  number would never be found. A commit without such an entry counts as searched.
- A failure that stops a lookup stops all lookups of that repository for 60 seconds, a value
  without a measurement, so that scrolling while offline sends no request per line. A commit
  that failed alone waits as long, and only it. A missing permission stops them until
  `forget`, because only the user can change it. A request of the user goes out in spite of
  these. A git call that failed is made again after the same time.
- A limit stops the lookups of the whole host, since it belongs to the token, until the time
  GitHub gave: 60 seconds when it gave none or one that has passed, and an hour at most, so
  that a wrong value cannot end the feature. No pause lasts longer from now than it was at its beginning, or a clock that is
  set back would make it longer by as much. Of several limits told for one host the latest
  end counts, since requests sent at once may not all be told it. Not even the user's request goes out then; the
  trace tells when the limit ends, and at that time the commits on the screen are asked again
  by themselves, or the screen would name a time at which nothing happens. When that request
  meets a limit too, nothing is sent at the end of it: a limit without a time would else cost
  requests every minute as long as the file is open. Only a limit met by a request that the
  screen or the user started is followed by another one. `forget` also ends the limits, since
  another account has a limit of its own. The other pauses
  end without a request, so that a server that does not answer is not asked over and over.
- In a shallow clone git finds a commit neither on a remote nor before a merge that lie behind the end, and says so without a doubt.
  `listBehindEnd` of the `repo` module tells of which commits that can be wrong.
  - A merge gives no number then: the commit can have come before it, on the branch itself or by another pull request. Nothing is
    stored either, since the cache is shared with whole clones, and nobody could tell there that it was in doubt.
  - The same holds for a better base that git did not find the commit in: its number is that of the way into this one, and not the one that a
    whole clone would tell. The search is stored as an open one, so that a whole clone goes on with it.
  - A commit that a better remote can have before the end is asked of the one that has it here, and a "none" of that one is not sure.
  - A commit that git finds on no remote, although one can have it before the end, is not said to be on none. It goes to the remote that the
    addresses alone name, for GitHub knows whether it was pushed.
- `refsChanged` compares the names and commits of the remote-tracking references, and the files that say where the history ends, with those
  read before the first commit was placed, and does nothing when they are the same: a commit
  or a checkout must not ask GitHub again about an open pull request. After a change, or when
  the list cannot be read, it forgets the remotes of all commits and the answers that live in
  memory only; what was shown stays until its replacement comes. A "no pull request" is kept
  too, but its commit is placed again: once another remote has it, such as an `upstream` added
  later, the answer of the first repository says nothing any more. An address changed without a
  fetch shows only after the next change of the references or `forget`. With another end of the history the numbers that the rules found go
  too, and so do the chains: `git fetch --unshallow` moves no reference and changes what every commit is built on.
- A commit with an open pull request that no remote contains after such a change was probably
  squashed and its branch deleted. It is asked about once more, of the repository that named
  the pull request: people want the number then, and the repository knew the commit already. A
  merged one is stored; without one the commit is shown as on no remote, and nothing is
  stored. Other commits on no remote stay unasked.
- For a commit on no remote the store is read for a merged pull request under the repository of
  every remote on a supported host, `upstream` and `origin` first, and the first one counts.
  Else a squashed commit would lose its number in the next window. Reading is no lookup: such
  an answer never changes and nothing is sent. A stored "no pull request" or local number is
  not used, because nothing says that the repository is the right one.
- A trace has a grade, which says how much the answer is worth, apart from a circumstance,
  which says why there is no better one (card `len-24`). Both can be there. No remote on
  GitHub at all counts as an unsupported host, without a name.
- `repositoryUrl` is the page of the repository that is asked, from which a view makes the
  addresses of a commit and of the numbers in its message. Which remote that is, is decided here
  alone; a view that chose again could lead to another repository than the pull requests.
- `pulls` tells more of up to `SHOWN_PULLS_MAX` pull requests, so that a reader can guess why a
  line changed without opening one: first the chosen one, then the others that contain the
  commit. A number that only the message names is neither told nor asked about: it says nothing certain, not even that it
  is one of a pull request. Without GitHub's answer it holds the local
  number alone. A title is text others wrote and is given as it is; whoever shows it keeps it
  from being read as markup.
- A commit is looked up to one of three depths. GitHub is asked about what a view shows a number of. Where
  the user turned automatic lookups off (`mayAsk`), the lookup ends after the store and the local rules,
  and only `ask` sends anything. For `knownOnly` commits, which a view lists without waiting for a
  number, only the store is read: the local rules would search the merges of a whole history. A commit
  that has a remote to ask and was not asked about says so (`not-looked-up`), or its missing number
  would read as "no pull request". While lookups rest, for a limit, a missing permission or a failure, it
  tells that instead, as nothing would be sent for it; with automatic lookups off it does not.
- `reopened` asks again about an open pull request whose page the user opened, because its state is
  never stored. It is automatic: with automatic lookups off it sends nothing.
- A view that says that it shows authors (`showsAuthors`) has their pictures, also of those of its `knownOnly` commits. Where none is known
  after the store was read, `createPictureAsker` asks GitHub about one commit of each such author, all of them in one request where the
  host takes several. It is apart from the lookup of numbers: it takes the picture from an answer and nothing else, changes no record of
  a commit and shows none as looked up. A picture that went through the lookup of numbers would write over a known number, and keep the user's request waiting.
  - It remembers authors, by host and mail address, and not commits, views or worktrees. An author is asked for once, whatever lines, views
    and worktrees show them meanwhile. Nobody is asked for one of whose commits a number is being looked up, listed or not:
    that answer brings the picture. The other way round a number never waits for a picture.
  - It asks only about a commit that a remote-tracking reference contains. That a commit has a repository to ask does not tell it: the user's request and
    a stored pull request give one to a commit on no remote. Without any such reference nobody is asked for.
  - A request that has left is not ended when the view shows something else, and its answer counts. One that has not left is dropped once no view
    shows any of its authors, who are free again then.
  - It looks when a view that shows authors is watched, when a job or a request of its own ends, and at the end of a limit. It has no
    timer.
  - Nothing is sent while the user has turned the lookups or the pictures off, or while the lookups of the repository or its host are stopped. That is judged
    in the moment of sending.
- What an answer means for an author who is asked for alone:
  - A picture is learned and stored. "None" is stored too, and the author is given up, as with a number.
  - An author whose picture was refused, or of whose commit GitHub does not know, is not asked for alone again until everything is forgotten, and nothing is stored:
    neither says that there is no picture.
  - After a failure of the network or the server, or without a sign-in, the repository is asked for no picture alone for `PICTURE_REST_SECONDS`, and
    the authors are free after that. The numbers do not wait: that of a single commit comes without a sign-in. The commit is not asked about with REST,
    which tells no picture. A number that failed does not keep its author from being asked for alone.
  - A limit stops the numbers of the host as well. At its end the authors are asked for once more; when that meets a limit too, nothing follows
    the end of that one. This is remembered apart from the same rule of the numbers, or a picture could have them asked for without end. At the end of a
    limit the numbers go first and the pictures wait for them, so that the numbers cost no request more than without pictures.
  - Each request has a `createPullsLookup` of its own. That of the numbers remembers failures, and a commit that failed for a picture
    would count as the first of two that stop them.
- `picture` never asks: it gives the picture GitHub sent with the commit's pull requests, else
  the one GitHub's no-reply mail address names, else that of another commit of the same author
  on the same host. A commit GitHub answered with REST or from an older answer has none of its
  own. A commit on no remote has a picture in the last two ways when the worktree has a remote on
  github.com; still nobody is asked about it.
- The tracer reads the mail addresses for that itself, by `mailReader`, for each commit that a view shows a number of. A view that had to
  give them could forget it: a commit that such a view showed first was asked for without its picture, the answer was
  stored so, and every view went on without one. The commits of `knownOnly` are left out where the view shows no authors, since a view lists
  them by the hundred. The addresses stay in memory, because the shared cache is no place for them. Without a reader the
  user wants no pictures, and nothing is read, looked up or asked for them.
- The picture of an author is stored too, so that the first commit of a new window has it before GitHub answers, and
  also a commit whose own answer was stored without one. An address holds for good: it names the account, and shows
  another picture when the account has one. That GitHub had none is believed for a day by the windows that open later, like "no
  pull request", since a person can add an address to an account. In a window it does not end before everything is forgotten, and neither
  does a picture that was refused or a request that failed, which are not stored: they do not say that there is none.
  - An author whom the store does not have is looked up there again after `RETRY_AFTER_SECONDS`, when a view shows a commit of theirs: a
    window that has just opened looks before the store can answer. Not at each line, since a miss reads the folder of the store.
  - What a commit tells of its author counts once in a window, and is written only when the store has another one. The
    commits of one address can tell different pictures, and each would else write over the other. "None" replaces no picture.
  - The user can turn the pictures off while something is on its way. So whether they are wanted is asked again before each
    reading and writing of the store. A picture that came meanwhile is stored when a view shows its commit after they were turned on again.
- Only GraphQL tells a picture, and a single commit is asked about with REST. The commit of the
  cursor's line is often alone, and its stored answer would never have a picture. So a single
  one goes by GraphQL too while its author is named and has no picture. An author GitHub gave
  none for is not asked for like that again for a day, and one whose request failed not in the window: a picture
  must not keep the lookup to a way that fails.
  - The number of a pull request must not come later or be missing because of a picture. So where a server refuses the GraphQL request
    of a single commit, or fails with an answer, the commit is asked about with REST at once, and the answer of REST is the one
    that counts. The repository is asked for no picture that way any more until everything is forgotten, unless REST needs a sign-in as
    well: that says nothing of the way of asking, and nobody tells when the user signs in by a terminal. A refusal is the only case
    in which a picture costs a request, one for a repository; only commits that were already asked about at that moment cost one
    each, and so does each press of the user while both ways refuse the token. After a limit, a request that was ended and a server that was not reached nothing is asked again, and a request about several
    commits is no other than without pictures.
- GitHub does not know the pull request of a commit that was rewritten after the merge. So before
  "no pull request" is shown or stored, the numbers in the titles of such commits, on the screen or
  not under the cursor, go in one request for each answer. The title is that of a squash or of a
  merge commit; its owner need not be checked, because GitHub is asked about the number itself. A merged pull request is then the answer
  for good. It is confirmed when the commit was written within `REWRITTEN_WITHIN_SECONDS` of the
  merge, because a squash or a merge writes the commit at that moment and rewriting keeps the
  author's time: of 345 commits that merges made in two repositories, all were. At another time it
  is unconfirmed, since a fork or a person may have given the number, and it is looked up again
  when the user asks. `verify:title-numbers` counts both on a public repository.
- A number in the title that is an issue or nothing is not told at all, one that is not merged is
  told as the number of the history. When GitHub does not say what it is, the commit has no answer
  and is asked again later.
- The store holds up to four entries per commit and repository, one per kind. The answer is read in
  the order `found`, `none`, `local` (card `prt-8`). No entry ever changes its meaning, so an older
  value that lands late, from another window or a rescue, cannot hide a found one. `found`
  holds only merged pull requests GitHub named, for the commit or for the number in its title. `writeEntry` is the only writer and takes
  GitHub's choice itself, not an entry, so an unsure answer cannot be stored by mistake.
- A `none` entry gives way to a later answer. In memory the later time counts, and an answer
  that is not stored itself, such as an open pull request, replaces the entry by one asked at
  time 0, which every reader takes for aged. Else the next window, or the next change of the
  references, would show "no pull request" again for a day.
- A `none` entry is a miss once it is a day old, and also when its time is in the future,
  because a clock that went back would otherwise keep it for longer than a day. The answer in
  memory ages the same way, and a wait after a failure that ends further from now than its
  length is over.
- Names of hosts, owners and repositories are in lower case in the key, and as GitHub gave
  them in the value, where the link is made from them.
- A `found` entry holds up to `SHOWN_PULLS_MAX` merged pull requests, the chosen one first, with
  their titles, so that a commit seen again needs no request for them. An open or closed one
  beside it is not stored, because its state may change. A stored title is the one of the day
  it was asked: a title changed after the merge does not show.
- An entry is `PLPR`, the version (u16), the kind (u8) and one more byte, then for `found`
  the author's picture, empty when it is not known, and each pull request as its number and merge time (u32), `<owner>/<repo>` and its title, empty
  when it is not known; for `none` the time asked and the number of the title that is no pull request, 0 without one (u32), and the picture; for `local` the number (u32) and the reference it was judged against; a text is its length
  (u16) and its UTF-8 bytes; all numbers are little-endian. That byte counts the pull requests of `found`,
  so that a cut entry is noticed, and has the flags of `local`: 1 `outer`, 2 `guard-refused`. For a `found` one the title named, 16 is added when it was merged at the time the commit was written, and 32 at another time. Anything else decodes as a miss.
- The entry of an author has a key of its own, `plumbline-picture`, its version and the SHA-256 of the host and the mail
  address, separated by NUL. Its value is `PLPA`, the version (u16), the time GitHub was asked (u32), the length of the address of the picture (u16) and
  that address in UTF-8, empty when there was none. A cut address could name another account, so one of another length is a miss, and so
  is one that `readPicture` of `tools/github` refuses for the host. The hash keeps the address out of the cache; whoever has a list of addresses can still tell which of them are there.
- The kinds are 1 `found`, 2 `none`, 5 `search` and 6 `local`. The last one has nothing after its header, whose last byte is
  1 while the local rules still have to answer and else 0; a version that does not know it never reads its key. The kind 4 and
  the name `mentioned` of a key are taken: early builds wrote them. The kind 3 was that of `local` up to 1.0.2, which stored a number also
  where a shallow clone had made it wrong. Nothing reads them, and none may stand for anything else.
- `verify:pr-rules` replays a stored sample of real commits with GitHub's answers against the
  rules.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-pr-trace-open-search — a search for the second number that did not end

- It goes on in the next window and after the references changed, beside a merged pull request and beside none, without
  a request and without showing a lookup; not once it ended, with a number or without one, nor for an answer that was
  stored without that entry; a failure is not shown, and it is made again a minute later.

### AC-pr-trace-titles — numbers in titles

- `(#N)` at the end of a title and `Merge pull request #N from <owner>/` at its start give
  a number; other forms give none.

### AC-pr-trace-local-rules — the three steps on real history

- Title, own merge title and innermost merge answer in this order, with the owner check,
  the `outer` and `guard-refused` notes, and no merge for a commit on the chain. A nested merge
  gives the same number on every checkout.

### AC-pr-trace-landing — the way of a commit into a branch

- Every merge on the way with its id, from the one on the branch itself inwards; a commit on the line of the branch came by none, and one
  that the branch does not contain is told apart from it. The line is read once for all commits.

### AC-pr-trace-local-calls — the git calls of the rules

- Any number of commits takes one call for their titles and one per base for its chain;
  only a commit off the chain without a title number takes a search, at most two at once;
  a cancelled request stops, and a failure is not an answer.

### AC-pr-trace-placement — the remote for each commit

- The fork for what only the fork contains, alone or beside its upstream; one repository
  under two names; the reasons why none is asked; the choice without remote-tracking
  references; no more remotes read than needed; a failure of git is no answer.

### AC-pr-trace-base — the base of a commit

- The candidates of card `prt-5` in order, a broken or missing one skipped; each commit
  gets the first that contains it, whatever the clocks said; a failure of git is no missing
  candidate; a base with two names is asked once, and about four commits at a time.

### AC-pr-trace-reach — what the remotes contain

- The commits outside one remote or all of them, whatever the clocks said, past broken
  references; one walk at most, which ends early; remembered until told to forget,
  the answers asked for last.

### AC-pr-trace-choice — one pull request out of an answer

- The earliest merged one, else the lowest open one, else none; only a complete answer is
  certain, and one with unread pages and no merged pull request is a failure.

### AC-pr-trace-pulls — the pull requests a trace tells of

- The chosen one first, then the others; the time that belongs to each state; what is missing
  when GitHub did not tell it; no more than the limit; titles from the store, without a request.

### AC-pr-trace-title-numbers — the title of a commit GitHub names nothing for

- The time at both limits; one request for all commits of an answer; what is stored and shown for
  a merged, an open and a closed one, an issue and nothing; a failure and a limit; the user's own
  request; the title of a merge; no request where GitHub named one, nor for
  a number elsewhere in the message.

### AC-pr-trace-pictures — the picture of a commit's author

- The one GitHub gave, that of a no-reply address, and that of another commit of the author, in
  this order; no request of its own, and by which way a single commit is asked for it; a commit
  on no remote; for the first view that shows the commit, whatever that says, and a commit that was only listed before; it is there in the
  next window for any commit of the author on that host, before GitHub is asked, and that there was none for a day, but not that it was refused; an entry that is damaged or cut;
  one writing for an author in a window; the number of the pull request where only the way that tells a picture fails, for one request more in a repository; nothing read or written once the pictures are turned off; nothing while the
  user wants none, and no mail address is in the store.

### AC-pr-trace-batches — how commits are sent

- On github.com one commit goes alone and two in a batch; on an Enterprise host five go one by
  one and at once, six in a batch; the first sizes of the two kinds of hosts; halving down to one, what is kept of it, and the failures that stop at once.

### AC-pr-trace-failing-commits — commits that fail alone

- One costs no other commit its answer and the host not its size; the second in a row stops
  the lookup, and hides no other for good.

### AC-pr-trace-trace — grade and circumstance

- What each answer of GitHub, each local answer and each reason give as grade, number, link,
  second number and circumstance; which answers are asked for again, and when.

### AC-pr-trace-tracer — commits on the screen

- Each commit is asked once, first from the store; a local number shows while GitHub is
  asked; jobs nobody waits for end; the user's request reaches a remote that does not
  contain the commit; ids of zeros are skipped; every git call is a background call.

### AC-pr-trace-settled — waiting until a commit is looked up

- A program that asks once and ends is told when the answer of GitHub is there, also when another job took over; it waits for
  nothing where nobody asked, nor once the tracer ends.

### AC-pr-trace-depth — how far a commit is looked up

- With automatic lookups off nothing is sent for a view, changed references or an opened page,
  while stored answers and local numbers show; the user's request is sent and answers once; a commit
  that is only listed gets its stored answer and no search, until a view shows it.

### AC-pr-trace-retries — when a commit is asked again

- Not within the pause after a failure, not after a missing permission until `forget`, and
  once after the references changed, with the old answer shown until then; a commit that failed
  alone does not hold up the others.

### AC-pr-trace-outdated — answers that no longer hold

- "No pull request" of another repository or older than an open one; the address a remote had;
  the end of a limit that is over; a commit on no remote is left to the user after a failure.

### AC-pr-trace-squashed — an open pull request whose branch is gone

- It is asked about once per change of the references; merged, still open, none and a failure.

### AC-pr-trace-stored-gone — a stored pull request of a commit on no remote

- It is shown as confirmed without a request, also for the user's; the order of the remotes;
  nothing else that is stored counts.

### AC-pr-trace-joined — the user's request beside a running lookup

- One request answers both; it goes on alone when the other is ended. A lookup
  that starts in the moment another one is ended is not left to that one.

### AC-pr-trace-sent — a request whose commit left the screen

- Its answer is kept and nothing is asked twice on the way back; what waits for a connection is ended, and
  so is every further request; a commit that comes back meanwhile is asked about once; `forget`,
  `dispose` and changed references end all of it.

### AC-pr-trace-scope — what a tracer remembers, and for whom

- Of one worktree, until told to forget, a stored "no pull request" for a day after it was
  asked; the user's request reaches the remote that has the commit; a settled commit does not
  wait for its job.

### AC-pr-trace-listed-authors — whose picture is asked for alone

- One request with one commit of each author whose picture is missing, none for those of the store; one whose stored answer has no
  picture; only a commit that is on a remote, whatever repository is known for it; not beside the lookup of a number of the author, not twice while the lines go by, and once for two
  worktrees, which are both told; dropped before it leaves, and kept once it has left; nothing for a view that shows no authors, nothing that the user has turned off, and nothing after the window is
  closed.

### AC-pr-trace-picture-answers — what an answer means for an author

- None, refused, a commit that is not known, a failure and a missing sign-in: who is asked for again, when, and in the next window; the numbers and
  states of the commits stay; the user's request and the failures of the numbers are not touched.

### AC-pr-trace-picture-limits — a limit that is met for a picture

- It holds for the numbers too, which are asked for at its end; one that lasts costs one more request, and the numbers none, also when the
  picture meets it late or alone.

### AC-pr-trace-kept — more commits than are kept

- One that was lost has its number and picture again without a request; none is lost that a view shows or lists, or that a
  job works on without a view; the worktrees share the limit.

### AC-pr-trace-references — which changes of references count

- A fetch and a push do; a commit, a new branch and a checkout do not; a list that cannot
  be read counts as a change; each worktree is told apart. Another end of the history does at the same references, and is told apart from
  them.

### AC-pr-trace-shallow — a commit in a shallow clone

- With real git: no number from a merge that came later than the one before the end, now, after the clone was deepened and in the next
  window, nor from the branch that is checked out while a better one can have the commit; a number stays where nothing before the end can
  change it; a search that a whole clone goes on with; a commit that a remote can have before the end is asked about, and one that is
  surely new is not; no sure "none" while a better remote can have it.

### AC-pr-trace-limits — the limit of GitHub

- The pause ends when GitHub says, within its bounds; it holds for the host and for the user's
  requests, and the trace tells its end, also for a commit nobody asked about; the latest end told
  counts. A missing permission holds until the user asks. A clock that is set back makes none of them longer.

### AC-pr-trace-limit-end — when a limit ends

- The shown commits are asked again, once and not earlier, and not after a limit that this
  request met itself, until the screen or the user asks; what shows the time is told;
  nobody is asked when none is shown, and no timer outlives the work.

### AC-pr-trace-interrupted — git calls that failed or were ended

- A failed call is made again after a minute, and one that was ended with its job as soon as
  the commit is shown again, without asking GitHub twice.

### AC-pr-trace-entries — the stored answers

- The bytes of key and value, the order of the kinds, the day of "no pull request", the
  parts that keep entries apart, the answers that are never stored, the kind that is passed over, and a miss for every damaged entry.

## Last Updated

With every change to a rule, to what is stored, or to the calls the rules make.
