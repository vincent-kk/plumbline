// The page of the graph in the window tests: scripts/window/test-extension.mjs bundles it as the script that the shell
// of the graph loads. It draws nothing. It tells the test what it hears, and says to the host what the test says.
interface Heard {
  readonly kind: string;
  readonly piece?: { readonly commits: unknown; readonly firstRow: number };
  readonly rows?: unknown;
  readonly value?: unknown;
}
declare const addEventListener: (
  kind: 'message',
  listener: (event: { readonly data: Heard }) => void,
) => void;
declare const acquireVsCodeApi: () => { postMessage(value: unknown): void };

const host = acquireVsCodeApi();
/** Numbers as they came, which a text of the message would not tell from a list. */
const numbers = (value: unknown) =>
  value instanceof Uint32Array
    ? { isTyped: true, count: value.length, first: [...value.slice(0, 5)] }
    : value;

addEventListener('message', ({ data }) => {
  if (data.kind === 'check:say') {
    host.postMessage(data.value);
    return;
  }
  const { piece, rows, ...rest } = data;
  host.postMessage({
    kind: 'check:heard',
    message: {
      ...rest,
      ...(rows !== undefined && { rows: numbers(rows) }),
      ...(piece !== undefined && {
        piece: { firstRow: piece.firstRow, commits: numbers(piece.commits) },
      }),
    },
  });
});
host.postMessage({ kind: 'ready' });

export {};
