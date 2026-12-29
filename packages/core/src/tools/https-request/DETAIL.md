# https-request — Contract

## Requirements

A secret in a header or a text of the user reaches only the server that the caller names.

## API Contracts

- `requestBytes` gives the bytes of an answer up to a limit that the caller names, and `sendRequest` the text of one up to
  `BODY_BYTES_MAX`; what follows is so for both. The bytes are counted as they come, since a server can name any length or none.
- `sendRequest` gives the response whatever its status, a redirect included: whether its secret may go there is for the
  caller to decide. It rejects with a `code` when no whole response came, and the message of that error can name an address.
- Requests go through the `https` module without an agent and with `rejectUnauthorized: true` on each request (card `gh-11`).
  That option alone does not protect the secret: the options of the shared `https.globalAgent` outrank it, and other
  extensions of the process loosen them for company certificates. So a request leaves only after its connection has a
  verified certificate that names the host.
- VS Code changes that module so that it follows the user's proxy and the certificates of the system, and replaces an agent
  a caller gives, or lets it bypass the proxy; the global `fetch` cannot demand the check of the certificate.
- The price is a new connection for each request inside VS Code, and a whole handshake for each: a resumed TLS session shows
  no certificate, so its name could not be checked and a good server would be refused.
- How long to wait is the caller's signal, and the request ends for the caller in the
  moment in which it aborts. Node tells of an abort only once the request has a connection, which a proxy that accepts and
  says nothing never gives. That connection to the proxy is of the agent and stays until the proxy ends it.

## Acceptance Criteria

### AC-https-request-options — what each request demands

- No agent, and the check of the certificate. What a certificate has to prove is tested with whole connections in
  `tools/github`.

### AC-https-request-stopping — a request that is given up

- At once, also behind a proxy that gives no connection, and before it began; a connection that comes later gets nothing; the
  signal is left without a listener.

### AC-https-request-bytes — the answer in bytes

- They are as they came; an answer that grows past the limit ends at once, though it goes on.

## Last Updated

With every change to what a request demands of its connection.
