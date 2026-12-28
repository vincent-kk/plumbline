# text-model — Texts Written by a Model

## Purpose

Asks a model for one text, and tells which models and efforts there are: through a program that the user has installed and
signed in to, `claude` or `codex`, or at the server of its maker with an API key of the user. All four look the same to a
caller. It knows nothing of what the text is for.

## Always do

- Start a program only from `lib/program/startProgram.ts`: without a shell, in an empty folder, and as the first of a group,
  so that what it starts ends with it.
- Take the names of models and efforts from the program or the server. None is offered by the code itself: only the form of a name is known, in `constants/names.ts`.
- Send a key only in the header of a request to the server of its maker, and hide it in whatever that server says.
- Give the model no tools, and drop the answer of a program that says it has some.
- Leave out the API keys of the environment, so that a subscription is used and nothing is paid without the user's word.

## Ask first

- Another program or company that gets the text, or another address of one of these.
- Reading more of an account than whether there is one and of what kind.
- Adding a runtime dependency.

## Never do

- Log a text, an answer, a key or the words of a program: they hold what the user works on.
- Keep a conversation on the disk or at a server, follow a redirect, or ask a second time by itself.
- Import `vscode`.
