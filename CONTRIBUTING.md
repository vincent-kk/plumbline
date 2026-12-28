# Contributing

Report a fault or ask a question in the [issues](https://github.com/vincent-kk/plumbline/issues). For a fault, say which version of
VS Code, git and Plumbline you have, what you did, what you expected and what came instead. The output channel `Plumbline`
holds a log. Read it before you paste it, since names of branches and titles can stand in it.

If you find a weakness that somebody could misuse, such as a way to a token or a key,
[report it in private](https://github.com/vincent-kk/plumbline/security/advisories/new) and not in an issue,
which everybody can read.

For a change of the code:

1. Open an issue first when the change is more than a repair, so that nobody works in vain.
2. Set up the project as [docs/development.md](docs/development.md) tells.
3. Add a test that fails without your change.
4. Run `pnpm run verify`. It ends with `VERIFY_OK`.
