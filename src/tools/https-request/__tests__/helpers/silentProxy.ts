import * as http from 'node:http';
import * as https from 'node:https';
import type { Duplex } from 'node:stream';
import { vi } from 'vitest';

/** What an agent calls once it has a connection. */
type Connected = (error: Error | null, stream: Duplex) => void;

/**
 * Makes the shared agents wait for a connection without an end, as behind a proxy that accepts one and says nothing.
 * @returns The requests that wait, and the way to undo it.
 */
export function silentProxy() {
  const waiting: Connected[] = [];
  const spies = [http.globalAgent, https.globalAgent].map((agent) =>
    vi
      .spyOn(agent, 'createConnection')
      .mockImplementation((_options, connected) => {
        waiting.push(connected ?? (() => undefined));
        return undefined;
      }),
  );
  return { waiting, dispose: () => spies.forEach((spy) => spy.mockRestore()) };
}
