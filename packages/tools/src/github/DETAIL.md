# github — Contract

## Requirements

The requirements are the cards `gh-1` to `gh-12`. This
document records the decisions of this module and the acceptance groups
the tests bind.

## API Contracts

- `readRemote` runs `remote get-url -- <name>` as a background call and gives a
  `RemoteTarget`: a repository on github.com or on a registered Enterprise host, or why
  there is none. `--` keeps a remote whose name starts with `-` from being read as an
  option. The address itself is never part of the result.
- `registeredHosts` is the one place that decides which entries of the user's list of
  Enterprise hosts can be used, so that the extension can name the others to the user.
- `isSignedInTo` is for a program that has no such list, as the command-line tool. It takes a sign-in of `gh` for the registration, sends
  nothing to the host, and keeps the token for the lookup that follows. `gh` takes a name below `github.com` or `github.localhost` for that
  host, and one below a tenant of `ghe.com` for that tenant, and gives the token of that; such names are refused before it is asked.
- `chooseRemote` chooses the remote to ask from the addresses alone: `upstream`, `origin`, then
  the only repository there is. It is here because both the lookup of a line's pull request and
  the pull request reviewer need the same choice; choosing by what a remote contains is
  `pr-trace`'s. It reads `upstream` and `origin` first and the others only when neither is on a
  supported host. When no remote can be asked, the reason names an alias before a foreign host,
  because the user can settle an alias with a setting.
- `github.com`, `www.github.com` and `ssh.github.com` are one host, `github.com`.
- A host is compared with its port. A web address names the port of the API too, so
  `https://ghe.example:8443` needs `ghe.example:8443` to be registered; the default port
  is dropped. The port of an SSH address says nothing about the API, so SSH is compared
  by name, and a name registered with several ports is unsupported.
- An SSH host that is neither github.com nor registered may be an alias of the user's SSH
  configuration. The setting `sshHostAliases` maps it; the mapped host must itself be
  github.com or registered. Without a mapping the target is `unresolved-alias`.
- An address with `?`, `#`, inner whitespace, more than one `@` before the host, or `@`
  in an scp-like path is refused whole, because parts of a secret would land in a name.
- `gh` is started only from `lib/gh/startGh.ts`: without a shell, in the root folder so that
  a relative `PATH` entry cannot find a program in the user's repository, with standard
  error discarded unread, and without a signal or a time limit: a `gh` that hangs cannot be
  told from one that waits for the user at a keychain dialog. So it goes on, but a lookup waits only ten
  seconds and then counts as without a token, which offers the sign-in. The next press of the user waits for the same `gh`
  while that runs, since another one would show another dialog, and starts one once it has ended. `GH_TELEMETRY=false` keeps it from sending data about its use, which would be Plumbline's and not the user's. Its environment lacks `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` and `GITHUB_ENTERPRISE_TOKEN` (card
  `gh-5`).
- `gh` is looked for on `PATH`, then at the fixed paths the caller passes, then at
  `GH_PATH`. Only a path that cannot be started leads to the next one, such as a `.cmd` on Windows that names no program; a `gh` that ran and
  failed is the answer of `gh`. The caller passes the fixed paths so that a test never
  starts the `gh` of the machine it runs on.
- A lookup of pull requests can be stopped in a second way, which only ends what has not left yet: the wait
  for a token or for a free connection, and every further request. A request on its way is answered,
  since the server does its work all the same and ending it saves nothing. A server that does not answer
  would then have every place taken by requests nobody waits for, and what the user asks for would
  wait for their end. So at most half of the places of a server are held that way: one more is ended
  at once, and those that left first stay, since their answers are the nearest.
- A cancelled lookup, and every lookup at `dispose`, stops waiting for `gh` at once and
  leaves it to end; a lookup that was cancelled before starts none.
- A failed or empty `gh auth token` falls through to VS Code's sign-in, unless the user
  named an account for the host: then nothing else is tried (card `gh-4`).
- `readBuiltInToken` is the one place that decides whether a `github-enterprise` session
  may be used. The public API does not say which server a session belongs to, so all of
  these must hold: VS Code's settings name exactly one server, it is `https`, it is the
  asked host with its port, the settings still say so after the session arrived, and the
  account label ends in ` - <server>`. The last one covers a provider that still serves
  the server named before. This leans on what VS Code 1.151.1 does, not on a promise:
  check it again whenever `engines.vscode` rises. If the label changes, sessions are
  refused, never sent elsewhere.
- Tokens live in one memory per client, by host and account. "No token" is remembered too,
  so lookups do not start `gh` again; `forget` clears it. A token is kept only when the
  account named for the host is still the one it was read for, because the setting can
  change while the sign-in dialog is open or `gh` runs.
- When VS Code's sign-ins change, `sessionsChanged` asks VS Code again for every token that
  came from it and forgets every "no token": who signs out there expects the token not to be
  used from then on. A token of `gh` stays, and VS Code is asked before `gh`, because the
  token the sign-in command just got must not give way to a `gh` token the host refused.
- Until VS Code has answered, such a host still counts as signed in with VS Code: another
  change or the user's lookup in that moment would else read `gh` first and bring back the token
  the host refused.
- Nothing tells of a `gh auth login` in a terminal, though the sign-in command advises it. So
  `retryMissingTokens` is called whenever the user asks for a lookup or runs that command,
  or the remembered "no token" would leave no way out but a new window.
- VS Code gives an existing session without a dialog, also one the host refuses. The memory
  therefore keeps the last refused token of each host, and the sign-in command demands a new
  session when VS Code gives that one again; else it would report a sign-in that is none.
- Requests go through `tools/https-request`, by which a token leaves only once the certificate of the server is checked
  (card `gh-11`). VS Code may replace an agent and its limit, so the limit of requests at once is the sender's own; it
  counts per server, so that a silent one holds up no other.
- The API of `<name>.ghe.com` is at `api.<name>.ghe.com`, without the paths of a server.
  Other names under `ghe.com`, and one with a port, have no documented address and are ignored
  when registered.
- `createGithubClient` gives the lookups: `pullsOfCommit` with REST, `pullsOfCommits` with
  one GraphQL request. Which of the two to use, how many commits to batch and which pull
  request answers are the caller's decisions. The answer holds every pull request GitHub
  named, the closed ones included.
- A title and the times of a pull request are extras: an answer without them, or with one that
  cannot be read, still counts. A title is cut at `TITLE_LENGTH_MAX`, because a server decides
  how long it is, and is never in the log.
- The request for the pull requests of several commits also asks for the picture of each
  author, so no request is sent to learn its address. An error about it is left out before the errors
  are judged, and an address that is refused counts as none: a picture fails and delays no pull
  request. REST does not name the commit's author in that answer, and the author of the pull
  request may be another person, so it gives no picture. `isPictureRefused` tells a picture that GitHub had an error about
  from none.
- `isAnswered` tells whether a failure is an answer of the server, after which another way of asking may do, or a limit, an end
  or a server that was not reached, after which none does.
- A picture is loaded by `author-pictures`, so its address tells a server that somebody looks. Only `https` addresses of `avatars.githubusercontent.com`, or for an Enterprise host of
  that host and the ones below it, count; no Gravatar. The query is dropped, and an address that
  asks for more than a version and a size is refused, since it could hold a mail address or a
  token. An Enterprise server that signs its pictures therefore shows none.
- `noreplyPicture` makes the address from the account's id in GitHub's own no-reply mail
  addresses, without asking.
- `pullsByNumber` asks for several numbers in one GraphQL request. Issues have numbers of the
  same row, so the query asks for either. `noPulls` has those that
  GitHub says are none, an issue or nothing; a refused one is in neither list, since it is not known.
  When GitHub fails on one number, the others still count.
- A review is opened by one question (`openedPull`): the facts that a diff needs, the description, what the user has read,
  the conversations, the decision and the checks. It also tells whether the branch is of a fork and whether it was deleted.
  When the branch of a fork is closed to the token, that alone is no failure: everything else is there. A token that may
  see all of it but the checks gets the rest, with the
  checks `unknown`, so that they do not pass for missing ones. No answer is kept here. Only the first hundred files and conversations come with it. `morePull` asks for the next
  hundred of both in one question, and its caller asks one after the other.
- Each conversation tells the id of the review that began it. A review that is sent is answered with nothing but its id, so there is no
  other way to know its conversations again. For a server that does not know the field all conversations count as `missing`.
- GitHub gives the first 3,000 files of a pull request and no more, from either end, and calls that their number too;
  `changedFiles` alone has all of them. So it is never known of a later file whether the user has read it.
- With more than two hundred files, `morePull` also asks for a hundred from the end at the same time, so that a large pull
  request takes half the time. `next` says how far both came. They are done when one side has a file at which the other one
  had arrived, which can be one step later than needed: no answer tells it sooner. A cursor is never computed, since its form
  is not documented. When the end alone fails or has nothing, the rest is read from the start. When GitHub has no more from
  the start, the end goes on until it arrives there.
- A server of an enterprise can be older than a field, and then refuses the whole question by the names of the fields.
  The question is asked once more without the parts that these belong to, `missing` says which, and the host is
  remembered until the window ends. A field that a review cannot do without is a failure.
- A list (`pulls`) has no more fields than its rows need: with the decisions and the checks it took three times as long.
  `pullMarks` asks for those of all rows in a second question, so that the rows can be shown before. The first page of a
  list also has the numbers of the other two lists, which needs no question of its own.
- Every list in a question has a length, also where only its number is read, since GitHub asks for one.
- The description is HTML that GitHub made of a text of others. It is untrusted like that text.
- What writes is a review and the marks of viewed files (card `gh-12`), and there is one way to it: `openWriting` asks
  whose token it is and which commit is the head, and its answer alone can `send`.
  - GitHub marks a file in the head of that moment, whatever commit the user has read, so the caller has to know the head
    right before. A commit that arrives between this question and the marks is not noticed.
  - What is sent goes out with the token that was answered. The question may be repeated with another token after a 401, as
    any other; what writes is not, since the new token can be of another account.
  - The review and the first 50 marks are one request, every further 50 another one, each after the answer of the one
    before and a second of rest, as GitHub asks for. No signal ends one, since GitHub could have done the work.
  - Each part of an answer is told apart: it arrived, or GitHub refused it by an error with a type, or nobody knows. A
    server error, a broken connection, an answer that cannot be read and an error without a type are of the last kind, and so
    is a review whose part is there without its id: it was made, and the caller has to look for it. Statuses that refuse a
    request mean that nothing of it was done. Whatever did not arrive ends the sending.
  - So that the caller can find a review whose answer was lost, `openWriting` can also ask for the last hundred reviews
    of an account. One of that account that cannot be read fails the question: to overlook it would send it twice.
  - The answer also has the time of GitHub (`answeredAt`), by which such a review is dated: the clock of a machine can be
    minutes off.
  - The words of a refusal are given to be shown, cut and never in the log.
  - Not tried on the real GitHub: how long 50 marks take, whether a review with comments is all or nothing, whether it
    takes one with comments and no text, and what it says to a commit that is no more in the pull request.
- Names of branches, titles and logins in those answers are text to show. No git argument may be
  made of them, so the facts carry the commits as checked ids.
- A pull request number the repository does not have is an answer (`undefined`). GitHub says so
  with an error about that one field beside a repository it did find; an error about the
  repository means that the token may not see it.
- "The repository does not have this commit" is an answer (`known: false`), apart from "no
  pull request" and from every failure. A 200 that cannot be read, or that carries GraphQL
  errors, is a failure, so that it is never stored as "no pull request".
- A REST page is followed by another while the `Link` header names one; without a header
  about pages, while the page is full. An entry without a readable merge time or repository, or with a
  number that is none, and a GraphQL list that does not say whether it goes on make the
  whole answer a failure, because a guess could turn a merged pull request into "no pull
  request".
- The owner and the name of a pull request's repository become part of a link in Markdown, so
  an answer with any other characters than GitHub allows in them is a failure; a hostile
  registered host could else end the link and add its own.
- GitHub documents no error type for the GraphQL limit, so both names in use count, and so
  do errors beside `x-ratelimit-remaining: 0`.
- A GraphQL error that refuses some commits of a batch by name is `failed`, so that the caller
  asks in smaller batches and finds them. One that refuses all of them, or that names none, is
  `auth-required`: a token without the permission is refused for every commit alike.
- `rate-limited` carries what GitHub says of its end, and nothing when that cannot be read:
  `retry-after` in seconds, else the time in `x-ratelimit-reset` when no request is left. The
  caller has the clock and decides how long to wait.
- 403 and 404 mean `auth-required`, because GitHub answers 404 for a repository the token
  may not see; a 403 at a limit is `rate-limited`. After a 401 the token is read again and
  the request repeated, once each.
- A redirect is followed only to the same scheme, host and port, since the request carries
  the token; any other redirect is a failure. Plain `http` goes to `127.0.0.1` only, for
  the test server.
- A failure and a `RequestEnd` hold a kind, a status or a system error code: no address, no
  header, no body and no error message, any of which could hold a secret. Only what GitHub says of a refused review or
  mark is given on, to be shown.
- The limits in `constants/api.ts` (30 seconds, 16 MiB, 3 redirects, 8 requests at once per
  server, 10 pages) are policy without a measurement. A commit with more is answered
  with `complete: false`: its earliest merged pull request may be among the unread ones.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker. The first four
groups are 59 rows of addresses; every row also checks
that no secret of its address is in a result.

### AC-github-remote-urls — addresses git printed, URL form

- Each row gives the form, host, port, prefix, owner, repository and support the
  table of the test lists.

### AC-github-remote-scp-local — scp-like addresses and local paths

- The same for scp-like addresses, push addresses and local paths; a numeric first
  segment is an owner, not a port.

### AC-github-remote-forms — other valid URL forms

- The same for upper case, default ports, IPv6 hosts and addresses with credentials.

### AC-github-remote-rejects — refused and foreign addresses

- Refused addresses leave every field empty; paths GitHub does not use are not GitHub.

### AC-github-remote-hosts — registered hosts and aliases

- Only a registered host is Enterprise, compared with its port; an alias resolves only to
  github.com or a registered host, and never replaces github.com. A host is listed once.

### AC-github-remote-read — reading through git

- `insteadOf` applies, the first of two addresses and the fetch address answer, and a
  missing remote is a git failure.

### AC-github-remote-choice — the remote that is asked

- `upstream`, `origin`, then the only one, among the remotes on supported hosts; otherwise
  why there is none; no address is read that the choice does not need.

### AC-github-gh-token — the token of gh

- `gh` gets the host and the named account, none of the four token variables, and no shell;
  the paths are tried in order; a failure, an empty output or a missing `gh` give no token.

### AC-github-gh-process — the process of gh

- Standard error is discarded; there is no signal and no time limit; the token variables are
  dropped in any case; a relative `GH_PATH` is ignored; a start is counted when it happens.

### AC-github-built-in-token — VS Code's own sign-in

- A github.com session is used as it is; an Enterprise session only under every condition
  above, also when the settings change while the provider still serves the old server.

### AC-github-token-memory — tokens in memory

- One `gh` start answers every later read of a host and account; a rejected token is read
  again once, also when several requests were rejected together; a named account never
  falls back; nothing serializes a token.

### AC-github-gh-wait — a gh that does not answer

- One at a time however often it is asked for; waited for only for a while; its late answer serves the next press.

### AC-github-sessions — the sessions of VS Code

- A session that ended is used no more and another takes its place; one stays in place of a
  refused `gh` token, also while VS Code has not answered; the sign-in command replaces one the host refused, and only that one.

### AC-github-lookups — the pull requests of commits

- Each host gets its documented addresses; both APIs give the same shape, every page is
  read up to the limit, which the answer tells, a commit is asked once, an unknown commit is told apart, and neither a name nor an
  id can change an address or a query. The title and the times come with the same requests, and
  a missing or odd one fails nothing.

### AC-github-pictures — the picture of a commit's author

- It comes with the pull requests; refused or odd, it fails none of them, and a refused one is told from none; only servers of the
  host, no secret and no mail address; the no-reply addresses of github.com.

### AC-github-numbers — the pull requests of numbers

- One request for all; an issue and a number of nothing are told to be none; a number of nothing,
  and what is refused or cannot be read, makes the answer incomplete; an error about anything else, or about each, fails it; no other value
  than a number of a pull request is sent.

### AC-github-failures — failures of a lookup

- Every refusal, unreadable answer and network error gives its kind, whether the server answered at all, and none of the
  server's text reaches the result or the log record.

### AC-github-request-ends — what the log is told of a request

- The failure that the lookup has of it, for each question: a page that is no answer and a refusal of GitHub come with a good
  status, and a commit that GitHub does not have is no failure; a body that makes its reader throw is one; one end for each request,
  also for the one whose token was refused.

### AC-github-refused-commits — commits the token may not see

- An error about some commits of a batch is a failure a smaller batch can narrow down; one
  about all of them, about the repository or about nothing named asks for a sign-in.

### AC-github-malformed — a 200 that says nothing sure

- An unreadable entry, a repository name GitHub would not allow, an unclear next page and
  errors in any form are failures, and
  a reached limit is told by either name or by the header.

### AC-github-answer-fields — single fields of an answer

- A default branch only by a name that git allows. What counts as the name of a repository, and errors that are no list.

### AC-github-waits — waits for a server

- As long as the server says and an hour at most; over at its time, and never further away than its length, also when the
  clock is set back.

### AC-github-pull-lists — the lists of the reviewer

- Each kind and each state with the numbers of the others, by one question; the next page asks for its own list alone; the
  marks of all rows by one question, whatever one row lacks; names and cursors change no query; an entry that cannot be
  read, or an unclear next page, fails the page.

### AC-github-opened-pull — a pull request that is opened

- All of it by one question, and further ones only for more than a hundred files or conversations; files from both ends
  at once until they meet, and from one of them when the other fails or ends; once more without what an
  older server does not know, and never again with it; refused checks; a branch of a fork, a deleted one, and one that is
  closed to the token; a wrong field fails it.

### AC-github-writing — what writes

- One question before, and then the review with 50 marks in each request; the order, the names and the values of its parts,
  of which none changes the text; nothing is repeated, not after a 401 either; what arrived, was refused or is unknown, for
  every kind of answer; nothing after a failure; the reviews of the account and the time of GitHub.

### AC-github-pull-facts — one pull request

- The facts of open, closed and merged ones; a number that does not exist is told from a
  repository the token may not see; ids, counts and states are checked; the review and the
  checks may each be missing; refused checks leave the review.

### AC-github-candidates — the repositories the user may choose from

- Every supported repository of the remotes once, `upstream` and `origin` first, with the
  choice made from the addresses or its reason; the address of a pull request is read for the
  hosts the settings allow and for nothing else.

### AC-github-transport — tokens and requests

- Twenty lookups start `gh` once; a 401 is repeated once; nothing is sent without a token, to
  another server, or without TLS; a silent server and an endless answer are given up. The end of each request tells
  which question it was.

### AC-github-connections — single connections

- No token reaches a server with an unknown certificate or one for another host, whatever the
  environment and the shared agent say; a silent server holds up no other; every
  way a connection ends gives an answer or a failure; the requests at once stay under the
  limit, and a waiting one can be cancelled. A trusted server that ends each connection
  answers every request, in a row and at once.

### AC-github-redirect-targets — where a redirect may lead

- Only to the same scheme, host and port, however the address is written.

### AC-github-hosts-apart — one client for several hosts

- Each host, with its port, receives only the token `gh` gave for it. A server is one of the user when `gh` has a token for it, which is
  read once for that and for the lookup; `gh` is not asked about a name that it would take for another host.

### AC-github-cancellation — a cancelled lookup

- It ends at once, in a request, behind a proxy that gives no connection or while `gh` runs, and so does every lookup at `dispose`. One that is
  ended only where it has not left keeps its request, and loses the wait for `gh`, for a free
  connection and for the next page. Only so many keep it at a silent server, the first ones, that the
  next lookup leaves at once; a server that answers loses none.

## Last Updated

With every change to what is accepted, where a token may go, or how `gh` is started.
