---
'plumbline-cli': patch
---

A commit that is on no remote that can be on GitHub, as in a repository without a remote, is told as that: `why` is `no-github-remote`. It
was `unsupported-host`, as if there were a server to sign in to. A remote on another server is still `unsupported-host` when its address has
the form of one on GitHub, `<server>/<owner>/<repository>`.
