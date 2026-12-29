# https-request — One Checked Request

## Purpose

Sends one HTTPS request that may carry a secret, and reads its whole response. It follows the proxy and the certificates that
its surroundings give to Node: VS Code gives those of the user, a program alone has them by the options of Node. It lets nothing leave before the server is proven to be the one that is
named. It knows neither what is asked nor what an answer means.

## Always do

- Check the server's certificate on every request, whatever the environment and the shared agent say.
- Name no agent: VS Code puts its own in place, and lets a given one bypass the proxy.

## Ask first

- Following a redirect, trying again, or keeping a connection.

## Never do

- Send without TLS, but to this machine, where the tests have their servers.
- Log a request, a response or a header.
- Import `vscode`.
