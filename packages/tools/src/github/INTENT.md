# github — GitHub Access

## Purpose

Reads the host, owner and repository out of a remote address, chooses the remote to ask by
the addresses, gets a token for a host
(`gh` first, then the sign-in that the caller has, such as VS Code's own) and sends HTTPS requests through `https-request`. The rules are the cards `gh-1` to `gh-12`.

## Always do

- Drop the user part of a remote address where it is parsed; it may be a token.
- Send a token only to the host that issued it and to that host's documented API address.
- Check the server's certificate on every request, whatever the environment says.
- Send what writes only with the token whose account the caller was just told, and never a second time.
- Treat a host other than github.com as GitHub Enterprise only when the user registered it: by a setting, or by signing in to it with
  `gh`. A remote is written by others, and could else lead a token or a question to any server.

## Ask first

- Another request that writes than a review and the marks of viewed files.
- Accepting another source of tokens or of trusted hosts.
- Adding a runtime dependency.

## Never do

- Start `gh` per lookup, pass it a signal, or stop it on a time limit: it may be
  refreshing a stored credential.
- Store or log a token, a remote address, or what `gh` writes to standard error.
- Choose which pull request answers for a commit; `pr-trace` does.
- Import `vscode`; the extension passes the sign-in as a function.
