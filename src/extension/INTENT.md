# extension — What Joins the Modules

## Purpose

Owns the extension's lifecycle, settings, commands and module wiring, and the rule
for what a log line may hold. It holds no feature logic. The rules are
the cards `sh-1` to `sh-15`; this file records only the
boundary.

## Always do

- Register providers on activation and do nothing else there; git work starts when
  a file document is first shown or a command runs (card `sh-10`).
- Read settings through `readSettings`, which keeps display settings apart from the
  result settings that become cache-key material (card `sh-11`).
- Log no remote address, git argument or error text, except the command of a write as the git
  module gives it, without credentials.

## Ask first

- Adding a setting, a contribution point or an activation event; each one changes
  the published manifest, and setting names are hard to change after release.
- Logging anything beyond the time, the exit code and the error kind.

## Never do

- Send usage data off the machine (card `sh-12`).
- Contribute a `browser` entry point; the web is not supported (card `sh-1`).
- Put feature logic here; it belongs to the module that owns the feature.
