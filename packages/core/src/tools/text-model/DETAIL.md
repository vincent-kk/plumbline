# text-model — Contract

## Requirements

One text for one press of the user, by the subscription they have already or an API key of theirs.

## API Contracts

- `createClaudeModel` and `createCodexModel` give a `TextModel`: `models` lists what can be chosen, `write` gets one text.
  Neither rejects; a `ModelFailure` tells the reasons apart that a user can do something about, and has the program's own
  words for all others. These words are for the user alone.
- `write` takes for a model a family (`opus`), a version of one (`opus-5.5`) or a whole name, without regard to capitals and to
  the sign between the parts. A family is its newest model at that moment, so that a new model needs neither a change here nor of
  the settings. All four read a name by `lib/names`, and no family is written there: it is read from the two forms
  `claude-<family>-<version>` and `gpt-<version>-<family>`. Any other name goes on as it is, without a list.
  - `claude` gets a family as it is, for it finds the newest one itself, or the newest one that an organization allows. For the
    others the models are listed right before the text is given: within the same conversation of `codex`, and by one more request
    to a server, which counts into the time of the text. When there is no list there is no text either.
  - A version that is not listed is written in the maker's form and asked for, so the refusal is the maker's own. No other
    model is taken in its place. A model that `codex` hides is never the newest one.
  - Between two names of one version, the one without a date is taken, and then the later date.
  - `isWanted` is asked after that and right before the text leaves, since the list gives the user time to decide otherwise.
  - `onModel` gives the name of the model that writes, for the log: as the one who was asked tells it, or else as it was asked for.
  - `modelFamilies` tells the families of a list for a choice. For `claude` the model behind a word comes from `resolvedModel`,
    which it tells from version 2.1.197 on (<https://code.claude.com/docs/en/agent-sdk/typescript>). An older one leaves it out,
    and then nobody says which model is the newest.
- A program is looked for by the path that the user named and nowhere else, or else on `PATH` and then at the fixed paths:
  VS Code that was started from the Dock can lack the `PATH` of the shell. On Windows npm installs a `.cmd`, of which the program that
  it names is started; one that names none counts as not found, as `launcherOf` of `platform` tells.
- Both programs speak JSON, a line at a time, and only a line feed ends one: a text can have U+2028, which JSON leaves as
  it is. A line that does not end within 16 MB is no answer: nothing more is read, and the program is ended as a failure. That
  form is in the types of their makers' packages and not in the
  documents of the command line, so a list that cannot be read is a failure and the caller lets the user write a name.
- A conversation ends with its answer, at the caller's signal, after `WAIT_MS` or with the program. The caller is answered
  at once, and the program is ended behind it: its input is closed first, since it may be writing a renewed sign-in,
  then it and all it started are asked to end, and then ended by the system. If VS Code itself ends meanwhile, the closed
  input is what ends the program.
- `claude` gets no setting of the user (`--setting-sources ""`): `--safe-mode` alone still sends their language and output
  style to the model, and the text came in another language than was asked for. `--bare` cannot use a subscription.
- Who has turned off what `claude` sends of its own by a variable keeps that: the variables for it are passed on as they
  are, for `0` turns it off as well. What their settings of `claude` say of it is not read, by the line above. Plumbline turns
  nothing off by itself, since other parts of `claude` depend on it.
  See <https://code.claude.com/docs/en/env-vars> and <https://code.claude.com/docs/en/data-usage>.
- `claude` names the kind of its key when it is asked for the models, so a text is not given to one that uses a key. It
  names the key again, and its tools for the first time, only once it has the text. If it names a key or a tool there it is
  ended, and its answer is dropped: the text has left by then, so nobody may say that nothing was sent. That no
  tool is there is up to `--tools ""`, `--disallowedTools` and `--strict-mcp-config`.
- `codex` is spoken to by its `app-server`: `codex exec` always has tools. A thread is opened with
  `isolatedDynamicTools`, which an older version passes over without a word, so the answer has to repeat it before the
  text is given. The list of its models depends on the sign-in.
- The settings of `codex` can name another provider, and it then says that no sign-in of OpenAI is needed. Nothing is given to
  it, for the caller has told the user that the text goes to OpenAI. Without an account nothing is given either. One that uses
  that sign-in is known by its name in the answer to the opened thread, which has to be `openai`; `onProvider` gives it, for
  the log. Settings that give `openai` itself another address are not told apart: no answer has the address.
- `createAnthropicModel` and `createOpenaiModel` ask `https://api.anthropic.com` and `https://api.openai.com` by
  `tools/https-request`, and nobody else: no setting changes the address, a redirect is a failure, and the `server` that a
  test passes has to be on this machine. Each press is one request, without tools and without streaming.
  - The key goes into `Authorization`. A key that no header can hold is refused without a request. The key
    becomes `***` in every text of an answer before anything is read of it, for its words are shown to the user.
  - Anthropic gives with each model the efforts that it takes. OpenAI gives names alone, also of models that write no text, so
    `efforts` is missing there and the caller lets the user write one. There is no usual model, so one has to be named.
  - An answer has at most `TOKENS_MAX`, thinking included. One that ended for any other reason than that it was complete is
    a failure with that reason: half a text looks like a whole one.
  - The limit of time of a list is one for all of its pages.
  - A good answer without a list of models is a failure, and not an empty list: a key is kept once the models were listed.
  - `store: false` keeps OpenAI from storing the answer. Anthropic's Messages API has no such choice.
  - The kinds of a failure come from the status, and from `error.param` and `error.code` of OpenAI. Of Anthropic a refused effort
    is known by its name in the words alone: a 400 has no code for it.
  - The requests, the answers and the errors are as these pages say:
    <https://platform.claude.com/docs/en/api/messages/create>, <https://platform.claude.com/docs/en/api/models/list>,
    <https://platform.claude.com/docs/en/api/errors>, <https://platform.claude.com/docs/en/manage-claude/api-keys>,
    <https://developers.openai.com/api/reference/resources/responses/methods/create>,
    <https://developers.openai.com/api/reference/resources/models/methods/list>,
    <https://developers.openai.com/api/docs/guides/error-codes>.
- Of an account only its kind is read. The answers also have an address and a name, which go nowhere.
- `codex` can keep a program from writing by the `sandbox` of a thread only where its makers support the system. What holds
  on every system is that the thread has no tools, and that an act of one ends it.

## Acceptance Criteria

### AC-text-model-claude — the text of claude

- Its models with their efforts; the text by standard input and none of it in the arguments; no tools, settings or
  session; a family and a version as it takes them; no text to a program that uses a key; tools, a missing sign-in, a spent limit and other refusals told apart.

### AC-text-model-codex — the text of codex

- Its models, also very many, the usual one first; the model of a family, found in the same conversation, and none without a list; a thread without tools, or no text; the last message alone; an act of a tool; a key, another
  provider, a missing sign-in, a spent limit and other refusals told apart.

### AC-text-model-anthropic — the text of Anthropic's server

- Its models on every page, with their efforts from the least to the most; what is asked, and no more; the text without the
  thinking; every end but a complete one; a refused key, a spent limit, a missing model, a refused effort and the rest.

### AC-text-model-openai — the text of OpenAI's server

- Its models, the newest first and without efforts; what is asked, and that nothing is stored; the last message; every end
  but a complete one; the same refusals.

### AC-text-model-names — what a name in the settings stands for

- A family as its newest model by number, its versions, what is no family, and a version that is not listed; that at both servers
  a new model is taken without a change of the name, a whole name needs no list, a text that is not wanted any more
  stays, and one limit of time holds for the list and the text; the families of a list, with what each is now.

### AC-text-model-keys — what becomes of a key

- It is in one header of a request to one server and in nothing that comes back; no other server, no redirect, no key that
  a header cannot hold; a signal, a silence, a proxy that gives no connection, a server that is not there and an answer
  without a list.

### AC-text-model-addresses — whom a key is sent to

- The two servers by their whole address, when no test names another one.

### AC-text-model-programs — the programs

- Where they are looked for; which variables they get; an empty folder, which is gone afterwards; a signal, a silence, a line
  without an end and an early end; nothing that they started is left, also when it does not listen.

## Last Updated

With every change to what a program is given, or how it is ended.
