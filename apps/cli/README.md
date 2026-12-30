# Plumbline on the command line

Tells which pull request code comes from: for lines of a file, for commits, and for all commits between two versions. Merged pull
requests are kept, so the next question about them costs no request; that there is none is kept for a day. An open one can still change, so
it is asked about each time, and `--offline` does not know it. The [Plumbline extension](https://github.com/vincent-kk/plumbline) for
VS Code shares this cache, and is not needed.

It is made for what `git` and `gh` do not do in one call, and for agents that would else ask about every commit alone.

## Use

```sh
plumbline-cli trace src/a.ts:10-40        # the pull requests that these lines come from
plumbline-cli pulls v1.0.0..HEAD          # the pull requests between two versions
plumbline-cli landed 1a2b3c4 --into main  # the merges that brought a commit into a branch
```

| Option            | What it does                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| `--json`          | Prints one line of JSON                                                    |
| `--offline`       | Asks GitHub nothing; what is stored and the local history count            |
| `--into <branch>` | For `landed`: the branch, or any other name of a commit; `HEAD` without it |

`npx plumbline-cli` starts it without installing it. Use the whole name: `plumbline` on npm is a package of somebody else.

It needs Node 22.21 or later and git 2.50.0 or later. GitHub is asked with the sign-in of the GitHub CLI: `gh auth login`, and for a GitHub
Enterprise server `gh auth login --hostname <server>`. Without a sign-in the numbers in the titles of commits and merges are told, marked as
such.

A remote whose address uses an alias of your SSH configuration, such as `git@work:o/r`, is not recognized.

Behind a proxy, or with certificates of your company, start it with `NODE_OPTIONS="--use-env-proxy --use-system-ca"`: Node then takes the proxy
from `HTTPS_PROXY` and the certificates from your system.

## For agents

An agent does not know of this program by itself. [The skill](skills/plumbline-cli/SKILL.md) tells it when to use the program and how to read its
answers. This adds it to your agents, such as Claude Code, Codex or Cursor:

```sh
npx skills add vincent-kk/plumbline
```

## The form of `--json`

`trace` and `pulls` give `groups`: the commits of one pull request, or those for which the same is known.

```json
{
  "file": "src/a.ts",
  "lines": { "from": 10, "to": 40 },
  "groups": [
    {
      "certainty": "confirmed",
      "pull": {
        "number": 18,
        "url": "https://github.com/o/r/pull/18",
        "title": "Open the door",
        "state": "merged"
      },
      "commits": [
        {
          "id": "…",
          "author": "…",
          "date": "2026-01-02T03:04:05.000Z",
          "title": "…",
          "lines": [{ "from": 10, "to": 12 }]
        }
      ]
    }
  ],
  "uncommitted": []
}
```

| `certainty`   | What it means                                                       |
| ------------- | ------------------------------------------------------------------- |
| `confirmed`   | GitHub names a merged pull request                                  |
| `open`        | GitHub names one that is open                                       |
| `none`        | GitHub names none that is open or merged; a closed one is in `pull` |
| `unconfirmed` | The number is from the title of the commit or of a merge            |
| `unknown`     | Nothing is known; `why` has the reason, such as `auth-required`     |

`landed` gives for each commit `way` (`direct`, `merged` or `absent`), `merges` from the branch inwards, and `pull`. It goes by the id of the
commit. A pull request that was squashed or rebased brings its changes into the branch under other ids, so its own commits are `absent`
although `pull` is merged.

A shallow clone, as many CI jobs make one, has no history before its end. git gives every older line to the commit at the end, so `trace`
tells that commit as `unknown`, and `why` is `history-cut`. In `pulls` and `landed`, `isShallow` is true when the end can make
a range wrong, so that commits are missing or its beginning has some of them already, when a commit is `absent`, which the branch can have
all the same, and when the branch is cut off before the merge that is told, so that the commit can have been there already. `git fetch
--unshallow` gets the rest.

When there is no remote, or none that has the commit can be on GitHub, `why` is `no-github-remote`. A remote on another server is
`unsupported-host` when its address has the form that GitHub uses, `<server>/<owner>/<repository>`, and else `no-github-remote` as well.

`pulls` and `landed` tell of 1000 commits at most, in the order asked and the newest of a range first; `isCut` says whether there are more.

The program ends with 0 for an answer, with 1 when git fails or something is not there, and with 2 for a command that it does not understand.
It is an answer as well that no pull request is known, also when git failed at that alone: `why` is `git-failed` then.
