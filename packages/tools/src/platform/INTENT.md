# platform — What Differs Between macOS, Linux and Windows

## Purpose

The one module that knows on which system the product runs, and what that changes: how a process is started, where a
program is found, which names and paths are the same, where a cache goes. Everything else asks here, so that a fault of
one system is repaired in one place.

## Always do

- Take the system as an argument, `kind`. Only `systemKind` and what touches a real process ask for it. So the tests of the ways of
  Windows run on every system.
- Give macOS and Linux what the caller had before it asked: a file, a name or a path as it is.

## Ask first

- Another system, or another question that has an answer for each of them.
- Another place that starts a process.

## Never do

- Start a program through a shell. `cmd.exe` changes empty arguments and signs such as `*` and `%`.
- Start a program on Windows by anything but its whole path. The system would look in the working folder first, and that is a repository
  which the user opened: a `git.exe` in it would run.
- Know git, GitHub, a model or a feature. What a program is started for is the matter of the module that starts it.
- Take `process.execPath` for Node: in the extension host it is a program of VS Code.
