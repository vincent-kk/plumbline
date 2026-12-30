# graph/actions — Contract

## Requirements

The cards `gv-6` to `gv-8` and `gv-11` to `gv-14`.

## API Contracts

- A `Preview` can only be made here: its type has a key no other module can name, and a run takes
  only an object that was given out and not used yet. So a screen cannot run anything without having
  the facts for its confirmation, and a second press runs nothing. What is given out is frozen,
  because the facts are compared at the run.
- An operation that needs no confirmation, such as a switch of branches, takes the same way. The
  screen shows no question then.
- A local step cannot be cancelled: git stopped in a merge can leave changes it does not know how to
  take back. `forceStop` is for a hook that never ends. It names the step, so that the next one, which nobody was asked
  about, goes on. The programs that the step started are ended before the repository is let go of,
  but for one that a hook put into a session of its own.
- An operation is done when git ended well, and `failed` with the words of git else: the graph shows what is there. Only a
  switch gives the end of its hook `post-checkout` as its own, so after an error `HEAD` is read, and when it is where it was
  to go the answer is `done` with what was said.
- A pull is a fetch and then a merge or a rebase of the very commit that came, since another program
  can fetch in between. Only the first can be cancelled. It ends as `git pull` for the settings that
  `pull.test.ts` lists; for an interactive rebase, several followed branches and values git does not
  know, the user gets the command for a terminal. As there, nothing is joined when the fetch was not whole, such as for a
  tag that the remote has moved.
- A remote can delete a branch, as after a merge on a website, and a fetch leaves its name here. The present branch then
  looks as if there were commits to pull, and `git pull` fails. So when a pull does not get the branch, the remote is asked
  for it (`remote-ref`). When it has none, the answer is `done` with `gone`, and nothing is joined. When the remote has it
  all the same, or does not answer, the user gets `git pull` for a terminal, whose words say why.
- A fetch finds out the same of the branch that the present one follows, and of no other. git notes in `FETCH_HEAD` every
  branch that came, so only for one that is missing there the remote is asked, once; a name that is not here is asked for
  never. Whatever fails after the fetch, the fetch is done all the same, and tells nothing of it. A fetch that prints what
  it did (`fetch-told`) would answer at once, but git then leaves out the submodules, which a fetch of the user's brings.
- Which remote a branch follows, and what that has it under, is what git tells with the references (`graph/data`), and is
  never cut out of the name here. The settings of a remote can keep `team/topic` or `refs/pull/5/head` as `origin/topic` and
  `origin/pr/5`, or all its branches in a folder of another name, and the name of one remote can begin with that of another. By
  the name here a push would make a new branch on the remote, a pull would ask another remote, and a branch that is there
  would be told as gone. What a question names is therefore what the call gets: the name on the remote.
  - git tells this for what a local branch follows. It has no question for any other name below `refs/remotes/`: `git remote show -n`
    lists the names there without those here, and wrong ones where settings overlap. So `delete-remote-branch` and the push of a branch
    that follows nothing take the usual name for such a one, unless a local branch follows that and shows it to be another.
  - Where two remotes are fetched into one folder, a name here stands for a branch of each. A pull and a push go by what the branch
    follows; `delete-remote-branch` takes the remote that the last local branch with that name follows, and the question names it.
  - A pull request can be followed and pulled. It is no branch there, so nothing is pushed to it or deleted.
- Where a push goes is what the branch follows, or else a branch of its own name on the remote that is named, or on the only one.
  - The question names the place where git by itself would not go, and the user agrees to that. The bar asks nothing where git would go
    there too (`isGitsPlace`): git tells the place (`%(push)`) with the references, and no setting is read to find out what it would
    do. A push cannot be taken back, so it errs only towards asking.
  - git would push what is checked out, and the page can name another branch when somebody has switched meanwhile. Nor does it push one
    that follows several (`branch.<name>.merge`), which the references do not tell.
  - It is asked with `push.default = nothing`, with another remote in `branch.<name>.pushRemote` or `remote.pushDefault`, and with
    a `remote.<name>.push` that gives other names or is `HEAD` alone. git does not tell the place for some of these, although it would push.
  - Two remotes, or two names of one, can be fetched into one folder. The name here is the same then, so the remote and the name
    there are compared as well.
  - A branch that follows one of another name is asked about whatever the settings say: one that was made from `origin/main`
    follows that, and would send its commits to `main`.
- A push that ended well tells the name here of the branch that it was to, when that is known (`stillThere`): the
  remote has it by then, also when it was gone before.
- In a clone of one branch only, a fetch of a branch that is gone fails with git's own words, `couldn't find remote ref`. They
  are repeated and not read, so nothing is told as gone there.
- The name of a branch that is gone stays until the user has it removed: it can be the only one that leads to its commits.
  `forget-remote-branch` removes this one name, and only while it leads to the commit that the user was told of. Nothing
  here prunes, which would take all such names of a remote away at once.
- Joining and reordering is one plan: the last commits of the branch in their new order. The new ones
  are made as objects with `merge-tree` and `commit-tree`, so a conflict, a missing signature or a
  cancel leaves only objects that nothing leads to. The branch moves in one step at the end, if it is
  where it was and the files are the same. The index and the files are therefore not touched.
- Every new commit is read back and compared byte by byte before the branch moves, since git tidies
  names and dates without a word. A commit whose author git would write otherwise is not rewritten:
  one without a name, from before 1970, or with letters its encoding does not have.
- A commit that stands alone keeps its message and its encoding. Joined ones are written in UTF-8 as
  the oldest one's author and time, and every other author is named in the message, also when the
  user's own text left them out.
- A commit that would be empty in its new place is dropped and told; one that always was is kept.
- `continue` and `abort` run git's command of that name, and nothing here foretells what it does. When git refuses, its words
  are the answer. With them comes one fact where they do not say why: git does not go on with a rebase while any tracked file
  has a change that is not staged, so these files are counted (`notStaged`).
- Several picked or reverted commits are begun in a terminal only, and `--continue` can end well there although it left one of
  them out. So going on with them is refused as `unsupported-operation`, and only an abort is offered.
- `git merge --abort` forgets the changes that it had put away before it brings them back. When it then fails, they are in no
  file and in no list. So the facts name their commit (`putAway`), and the outcome gives it.
- git refuses to abort a merge or a pick over a file whose time changed and whose contents did not, as when an editor or a
  build writes it again. So the index is refreshed first.
- git ends an abort well also when it did not go back, as when several commits were picked and the user made one meanwhile. Only
  its words tell that, so they are part of what an abort gives (`said`), and of no other one: a hook can speak in each.
- A step that only makes objects can end in ways that it knows, as with a conflict. Any other end is a failure with the words
  of git, and nothing has changed.
- When the window is gone, the call that git is at goes on as `git` tells it (`packages/tools/src/git/DETAIL.md`), and no other
  call follows. What is found then:

  | Operation                                                                                                                                                       | When the window goes, and what is left                                                                                                              |
  | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
  | One local call: switch, check out, create, rename, remove the name of a remote branch, reset, cherry-pick, revert, rebase, drop, stashes, tags, abort, continue | All of it, or a conflict as git leaves one                                                                                                          |
  | Merge                                                                                                                                                           | While its title is made nothing; after that all of it, or a conflict                                                                                |
  | Squash, reorder and their undo                                                                                                                                  | Until the branch moves nothing but objects that no name leads to; then all of it. `Undo` is not offered any more, but the reflog has the old commit |
  | Delete a branch here and on its remote                                                                                                                          | The branch is gone here and can still be on the remote                                                                                              |
  | Pull                                                                                                                                                            | What was fetched, without the merge or rebase, or all of it                                                                                         |
  | Fetch, push, delete on a remote                                                                                                                                 | The call ends early. Each reference is at its old or its new commit                                                                                 |

  A rebase, one that conflicts and a merge were
  measured; the others follow from the calls that they make.

- Hooks of a commit do not run, and other branches do not move, whatever `rebase.updateRefs` says.
  The preview tells which hooks do not run and which signatures are lost. On Windows a hook can be an `.exe`, which git starts when there is none without.
- A branch is deleted on the remote along with the local one only when both have the same name and it is not
  the default branch there. A branch that was made from `origin/main` follows that until it is pushed, and
  would else take `main` away from everybody. Which one is the default is known from `refs/remotes/<remote>/HEAD`,
  which an ordinary fetch writes when it is not there. A fetch of some branches only does not, nor a first push,
  and then the remote one stays too. When the remote chooses another default branch later, git
  does not follow, and nor does this. `delete-remote-branch` has no such rule: the user names
  the remote branch itself.
  - git writes that `HEAD` in two ways: a fetch puts the name on the remote behind the remote, and a clone the name here. Where the
    settings give branches other names here, both are compared, or the default branch would be taken for any other one. When a
    clone wrote a name outside the folder of the remote, nothing is known of the other branches, and they stay.
  - `git clone -c remote.<name>.fetch=…` keeps the usual setting beside that one, so that a branch has two names here. Under the
    one that `HEAD` does not lead to, `delete-remote-branch` does not say that it is the default one.
- A branch is deleted on a remote only while it is where the last fetch found it. git says `stale info` when it has other
  commits there, and says the same when it is gone, as after a merge on the website. So after these words, and only then,
  the remote is asked what it has. When the branch is gone, that is no failure: its name here is removed, if it is still
  where it was, and the answer is `done` with `wasGoneOnRemote`. When it has another commit it stays, and the failure has
  `remoteMoved`. When the remote does not answer, the first failure is the answer.
  - The question goes to the address of a fetch. Where a push goes to another one, or to several, nothing is asked, since
    the answer would be about another repository.
- In a shallow clone git takes the commit at the end for the first of all, whose change is every file: a revert of it would delete files
  that it never touched. So nothing picks, takes back or takes out that commit, and nothing makes commits again that the other side, or a
  remote, can have behind the end (`history-cut`). git does all of that without a word.
  - A merge and a pull that joins are done all the same. The facts say that the counts can be wrong (`isInDoubt`). git refuses to
    join histories that have nothing in common here. Where it sees only an older common commit than the real one it joins on that, as in a
    terminal, and can bring back what was taken back since, so whoever asks the user says that too. To refuse more would stop the usual pull of a shallow clone whose
    remote merged an older branch.
- `undo-rewrite` knows the last rewrite of a repository while the window is open. Whoever asks for it
  without a question to the user names the commit that this rewrite made, so that no later one goes back.
- What git does to files is left to git, and no copies are made. A switch and a fast-forward run with `--no-overwrite-ignore`, so
  that git stops before a file that it ignores and names it. For the other operations it has no such option: a merge that
  makes a commit, a rebase, a pick, a revert and a stash write over an ignored file without a word, and a hard reset does so
  over any file that the commit has too. None of that is foretold: which paths git writes depends on every commit
  on the way, and only git knows it.
- Settings of the user hold also where they do more than was asked for, and nothing foretells what they add. The answer has the
  branches that a rebase moved along, by comparing all of them before and after, and every reference that a push sent.
- While a remote answers, the user can go on in a terminal. `HEAD` is therefore read again after a
  network step, and the run is refused as `changed` when it is elsewhere.
- git ends well although changes it had put away for a merge or a rebase do not fit any more, and makes a stash of them. The
  newest stash is therefore compared with the one before: another one makes the answer `stopped` at `stash`, with its id.
- An operation that git leaves unfinished is `stopped`, in a conflict or not, as when a hook refuses its commit: git waits for
  the user. Files can be in conflict from before, and a failure is no stop at those. So an operation of which a call joins histories or
  brings changes back (`canConflict`) counts them first and again after it, from the index alone: `git status` tells the same number, and
  compares every file for it. It can also fail where the call did not, as when the program of a filter is missing or a setting
  that only it reads is wrong, and a merge that ended well would be told as failed. The others do not count at all.
  What git was in the middle of is among the facts.
- git knows a stash by its place, which changes with the list. It is applied by its commit, and dropped
  by its place in one call. Another program can change the list just before that call, so which one is really gone
  is told by the id that git prints, never by a list read before or after. When the commit
  of the newest one is missing, git gives none of them, and every operation on them is refused.
- `git stash push` ends well when it finds nothing to put away, as when only a submodule is at another commit. So the
  list tells whether a stash was made, and without one it is refused as `nothing-to-do`: a confirmation would else name an
  older stash as the way back.
- There are six answers. A cancel is one of its own, since the user chose it and a screen must not show it as a failure. So is a
  stop by `forceStop`, also when it came in a hook after the work. A push that was cancelled may have reached the remote.
- A git that is ended by force cannot remove its locks, and each later git then fails with words that do not say how it came. So the answer
  names those that are there. Nothing here removes them: another git can be at work, and its lock looks the same.
- A run whose facts differ from those of its preview is refused as `changed`, for every operation
  alike. Facts are only what a confirmation tells or a step needs: with the uncommitted changes in
  all of them, a file saved meanwhile would keep a branch from being made.
- What is removed or overwritten comes back as an id: the end of a deleted branch, the object of a
  deleted tag, a dropped stash, the branch before a reset, and what a push wrote over, for each address.
- A merge gets its id and the title git would have made for the name. A tag with a message is merged
  as its commit, so that its message is not in the merge.
- The views hear of an operation once, after it has ended, through the gate before the watch; the
  answer comes after that, unless another operation held the repository right after its last step; the views hear of both
  when that one ends. An operation that was refused before its first step tells nothing.
- A refusal has a reason by name and never a text. What git or a hook refused is a failure with
  their text.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-graph-actions-run — a run

- Nothing by a preview; once by its own preview; nothing when a fact changed or another write runs; a
  hook's words after a failure; a cancel before the first step; no cancel in a local
  step, and its stop only by its name.

### AC-graph-actions-command — a command for a terminal

- A shell gets exactly the words; PowerShell only what it passes on, with the round quotes that it takes for straight ones doubled: a
  name could else end the text and go on as a command.

### AC-graph-actions-locks — the locks that a stopped git leaves

- Named when git was ended by a cancel or a stop, with either form of references, with the command that removes these files and no other one; nothing without a lock, or
  when somebody else ended git.

### AC-graph-actions-create-branch — a new branch

- Any name git takes, at any commit, switched to or not; the names it refuses or has already.

### AC-graph-actions-switch-branch — what is checked out

- A branch by a name that reads as something else, a remote one, a commit; changes and an ignored
  file in the way; a hook that fails after it; what is no switch.

### AC-graph-actions-rename-branch — another name

- What it follows stays; names that are taken or none.

### AC-graph-actions-delete-branch — a branch that is deleted

- Its commit comes back; merged or forced; here and on the remote, with a remote that moved, that lost it already, that does not say, that is
  not followed, or that needs a sign-in; never one of another name, nor the default one there.

### AC-graph-actions-default-branch — the default branch of a remote

- Known after an ordinary fetch, also of a remote with a slash in its name, and when the settings, also those of a clone, give its branches other names here; not known after one of some
  branches or a push; deleted on the remote only when the user names it.

### AC-graph-actions-merge-rebase — two histories

- git's own titles; with and without a commit; conflicts and the way back; what is on a remote already; the branches that moved along.

### AC-graph-actions-commits — single commits

- Taken out, picked, taken back and reset to, with the end before and after;
  conflicts that are solved; every refusal.

### AC-graph-actions-shallow — where a shallow clone ends

- With real git: the commit at the end is not picked, taken back or taken out, and the one after it is; commits that another branch or a
  remote can have behind the end are not made again, by a rebase, a pull or a drop; a pull that git can join is done; counts, and that a
  branch is not merged, are told as doubtful, and as sure once the clone is whole.

### AC-graph-actions-tags-stashes — tags and stashes

- The object of a deleted tag; stashes known by their commit; untracked files only when wanted; a
  stash that does not fit; no stash where nothing was put away.

### AC-graph-actions-remotes — remotes

- A push where it is followed or not, over another end only when wanted and only while it is the known
  one; branches and tags deleted under the same condition; tags that follow; several addresses; a
  fetch; a cancel on the way.

### AC-graph-actions-push-place — where git would push

- For each setting that decides it: where nothing is asked, a dry push of git goes to the same remote and branch; asked with a branch
  of another name whatever is set, and with one that follows none.

### AC-graph-actions-pull — a pull

- The same history, index, files and stash as `git pull`, by settings and by what each side has; a way
  that has to be chosen; what is left to a terminal.

### AC-graph-actions-pull-meanwhile — a pull while others work

- The commit it fetched, whatever came since; a conflict; no branch to follow; git's own way to write
  an address; nothing joined after a fetch that was not whole.

### AC-graph-actions-gone — a branch that its remote has no more

- Told by a pull for each way to join, which joins nothing, and by a fetch from its remote or from all; not of another remote; a remote that
  has it again, does not answer, or answers with an error; a cancel; a name that git or the user removed; the name removed alone, and only where
  it was.

### AC-graph-actions-followed — what a branch follows

- By settings that keep a pull request, a folder of branches, or all in a folder of another name, and with two remotes of which
  one's name begins with the other's: there while the remote has it, also when a setting leaves that out of a fetch, and gone once it has not. A
  push tells of it. Nothing is asked for a branch that follows none, or one of this repository.

### AC-graph-actions-named-remotes — branches with other names here

- As usual, from one folder of branches, into a folder that no remote is named after, and beside a remote whose name begins alike: a
  pull that ends as git's own, a push and a forced one where the question says and nowhere else, a new branch, one that is deleted by its
  name here or with the local one, and one that is renamed; none is deleted that went on there. Two remotes in one folder. A pull request is pulled with git's title, and gets no push.

### AC-graph-actions-rewrite — joining and reordering

- Only the branch changes, with either form of references; the first commit of all; what a confirmation
  needs; undo, also after a hook that was stopped; a branch that moves and a cancel meanwhile.

### AC-graph-actions-rewrite-refusals — what is not rewritten

- A plan that is not whole, a conflict, a merge, the end of a shallow clone, other files, no branch.

### AC-graph-actions-rewrite-contents — what a new commit keeps

- Author, time, message and encoding to the byte; joined authors; empty commits; signatures.

### AC-graph-actions-read-back — new commits before the branch moves

- Any other files, parents, author, encoding or message is refused.

### AC-graph-actions-rewrite-like-rebase — the same as a rebase

- Files, authors and messages of `git rebase -i` for the same plan, in histories by chance.

### AC-graph-actions-names — the names of files

- A name that is UTF-8 is its own text, whatever else is in the output; of two others none is taken for
  another one.

### AC-graph-actions-continuing — going on with an operation

- Done only when nothing is left; stopped again at the next `edit`, which git ends well too; the words of git in a conflict, and
  how many files are not staged in a rebase; several commits are left to a terminal, and an abort ends them; the words of git when an abort did not go back, and none of a hook when it did.

### AC-graph-actions-meanwhile — changes between a preview and its run

- More changed files before a reset; another operation before an abort; another stash in the place, whose id is the one that git tells.

### AC-graph-actions-told — answers that are true

- A pull while `HEAD` goes elsewhere; the stash of changes put away that do not fit; the end that each address had; a rebase that
  stopped after its first commit; a listener that fails, and a stop that was meant for the step before.

### AC-graph-actions-older-conflicts — files that were in conflict before

- A failure is none of a stop at them, for each operation that can leave none, which does not ask for the state of the files, and for one that can.
- What is told where git cannot tell the state of the files: why a call failed, that one ended well, and where one stopped.

### AC-graph-actions-issue — what is given out once

- Another object, one made by hand, and a second use are a `TypeError`; the facts cannot be changed.

## Last Updated

With every operation, answer or reason.
