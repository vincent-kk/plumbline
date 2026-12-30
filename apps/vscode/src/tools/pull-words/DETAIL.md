# pull-words — Contract

## Requirements

A pull request of a commit is told in the same words, with the same icons and colors, in a hover, beside a line, in a
list, in the graph and in the reviewer. A name such as `prt-4` marks one decision wherever it is used.

## API Contracts

- What is known comes from the tracer, `pr-trace`; here it is only said. `pullFacts` gathers what a place may tell of a commit,
  `pullWords` says one pull request, `pullNotes` that there is none or that the history names another number, and
  `circumstanceRow` why there is no better answer. A place that puts them together by itself would say something else as
  soon as a state is added.
- `Look Up Pull Request` is offered where asking may change the answer: not while it is looked up, not at GitHub's limit, not
  for a confirmed number and not without a GitHub repository to ask.
- The tracer tells of a commit that no remote on GitHub has as on an unsupported host without a name. That is said as `No GitHub
remote has this commit`, without the setting for Enterprise servers, since there is no server to name there. The words hold in a
  repository without a remote, for a remote that is a folder, and beside a remote on GitHub that lacks the commit.
- The reviewer tells GitHub's failures in the words of `circumstanceRow`, so that it speaks as the other places do.
- Beside a commit stands the pull request that `containingPull` gives, on every page and in the hover. It differs from the number of the
  trace where GitHub names only closed ones: then no one brought the commit, but the first one is told of all the same. Its icon is
  that of `pullIcon`: of its state, and until that is known of the grade of its number.
- The sign-in ends with `…` wherever it is a button, since the dialog of VS Code follows.
- The entry point can be loaded in a browser, where the pages of the graph and of the reviewer run. So it takes only types of
  `pr-trace`, whose own entry point leads to Node.
- A pull request whose title is that of the commit above it is told by its number alone, `#285 merged 1 year ago`,
  since the same words twice only take room. The number is the link then. The titles are compared without the number
  of that pull request at the end of the commit's; other letters, another number or a title that GitHub cut make
  another title, because a difference that is left out would be a wrong claim.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-pull-words-icon — the icon of a pull request

- The icon and the color of a known state; else the icon of the grade, without a color.

### AC-pull-words-circumstances — why there is no better answer

- Every circumstance has its icon and text, with the host, the setting or the time it is about. A commit that no remote on GitHub has
  is told as that, without a setting.

## Last Updated

With every change to a text, a rule or a trigger above.
