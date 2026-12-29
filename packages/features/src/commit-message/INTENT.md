# commit-message — A Commit Message for the Changes

## Purpose

Reads the changes that are about to be committed and the last commits, asks for a message by an injected function, and
gives it back ready for the message box. It knows neither who writes the text nor where it is shown.

## Always do

- Withhold the content of a file that a rule of the user names, by its old name as well. Its name and its counts are sent.
- Match a patch with its file by the name in it, and drop what matches none: by their order, the content of a withheld file
  could go out under another name.
- Hide known secrets in each line before anything is cut, since half a token is not recognized.
- Say in the text what is left out of it, and tell the caller.

## Ask first

- Sending anything else: another file, a name or an address of a person, or more of the history.
- Reading the changes without a press of the user.

## Never do

- Change the index, a file or a reference. An untracked file is read from the disk and never added.
- Follow a symbolic link: it can lead out of the repository.
- Import `vscode` or `@plumbline/tools/text-model`.
