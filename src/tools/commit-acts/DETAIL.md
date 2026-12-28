# commit-acts — Contract

## Requirements

What can be done with a commit does the same wherever it is offered, under the same name and icon (card `len-20`).

## API Contracts

- Open Commit as Patch opens a read-only document with the commit's header, stat and patch. The documents and comparisons are
  those of `revisions`.
- The page on GitHub is made from the repository of the trace, without a request, so a commit nobody looked up yet has none,
  which is said.
- `changeTitle` names a comparison by both commits, and the file as it is now by `Not committed yet`. Its arrow counts as pictographic in Unicode, but it is drawn as text; it is
  the one exception to the rule against emoji (card `len-11`).
- It uses `vscode`: opening, copying and telling exist only there.
- Open Commit opens every file the commit changed side by side in one editor: the first parent on
  the left, as the patch has it, or nothing for a first commit. A merge therefore shows what it
  brought to the branch it was made on. The user pressed something, so git may fetch in a partial clone.
- The place where it was asked for comes into sight once VS Code has drawn the files: the line of a file, as the commit has it. A place without a line or
  without a file, as a row of the graph, is no fault.
- The files that `pageAround` of `tools/revisions` chooses are opened: all, or 1,000 around the file of the place. The title says which, and a message of how many.
- The message goes away, and the user wants the others only after reading for a while. So a tab that lacks files has a button for those before and one for those after,
  as long as it is open, each only where there are some. No button opens all, because VS Code stands still for a minute with some thousands.
  - The tab is named by `plumbline-cut-commit` with the folder of the worktree, the commit and which files are open. The scheme and the form of the query stay as they are,
    or a tab that VS Code brings back would lose its buttons.
  - Such a name is read as if it were forged. The worktree is looked for in the folder again; that none is there is said.
  - The others take the place of the tab and begin with the first of them. When all of them are submodules nothing opens, which is said.
  - Where VS Code has only its public command for comparisons, the tab has no name of ours and no buttons; the message is there all the same.
- A shallow clone lacks what was before its oldest commits; every file of such a commit looks added, and
  the message says why. A commit with no text to compare, one that changed nothing or only a
  submodule, opens as a patch, and so does one whose files cannot be read, since that document
  tells the reason.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-commit-acts-open — the files of a commit

- Its files against the first parent under the id and the summary; the first commit; more files than
  are opened, around the place; the oldest commit of a shallow clone; the patch where there is nothing to compare or
  nothing could be read, and when it is asked for.

### AC-commit-acts-rest — the files that were left out

- The buttons at a tab that lacks files, also without a place, and at no other; page by page to the end and back, in place of the tab; each of two
  tabs opens its own commit; the worktree found again, or that there is none; the patch when git cannot read the commit any more; an
  address that this module did not write.

## Last Updated

With every change to a text, a rule or a trigger above.
