# plumbline-cli

## 1.0.3

### Patch Changes

- A commit that is on no remote that can be on GitHub, as in a repository without a remote, is told as that: `why` is `no-github-remote`. It
  was `unsupported-host`, as if there were a server to sign in to. A remote on another server is still `unsupported-host` when its address has
  the form of one on GitHub, `<server>/<owner>/<repository>`.
- In a shallow clone a commit no longer gets the number of a pull request that was merged after it. It got one when a later branch was built on
  the commit and the history between both was missing. Such a number was also kept for the other clones of the repository, so numbers that
  were found without GitHub are looked for once more.

  A commit that was pushed before the clone ends is looked up on GitHub. It was said to be on no remote branch. When you fetch the rest of the
  history, the answers follow at once; before, they stayed until the next push or fetch moved a branch.

- The reason for an option that is not understood is one whole sentence. It broke off in the middle of an example and ran into the next
  sentence.
- In a shallow clone, as many CI jobs make one, the answers no longer hide that older history is missing. `trace` named the pull request of
  the commit at which the clone ends for every older line, as `confirmed`; now such lines are `unknown`, and `why` is `history-cut`. `pulls`
  and `landed` have a new field `isShallow`: it is true when commits of a range can be missing, or be in its beginning already, when a
  commit is `absent` that the branch can have all the same, or when it can have come into the branch before the merge that is told. In each
  case the program says that `git fetch --unshallow` gets the rest.
- `trace` says so when the folder of a file is not there, or when you name a folder in place of a file. It only said that git gave no answer, or
  that the folder is in no git repository.

## 1.0.2

### Patch Changes

- The first version. `trace`, `pulls` and `landed` tell which pull requests lines and commits come from and how they got into a branch, with
  `--json` and `--offline`. A skill tells agents when to use it.
