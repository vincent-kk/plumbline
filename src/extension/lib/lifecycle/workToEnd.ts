/** What goes on when the window closes, by which VS Code can be made to wait. */
let rest: () => Promise<void> = async () => undefined;

/** Names what to wait for; `activate` calls it, since VS Code hands `deactivate` nothing. */
export function setWorkToEnd(next: () => Promise<void>): void {
  rest = next;
}

/** Resolves when it has ended. */
export const workToEnd = (): Promise<void> => rest();
