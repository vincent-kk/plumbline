import type { PageMessage } from '#vscode/features/graph/host';
import type { Speaker } from '../../types/speaker';

interface Sent {
  readonly kind: PageMessage['kind'];
  readonly [field: string]: unknown;
}

/** What the page says without a press. */
const BY_ITSELF: readonly PageMessage['kind'][] = [
  ...(['visible', 'select', 'notify', 'follow-pull', 'leave-pull'] as const),
];

/** @param post - Sends a message, as VS Code's `postMessage` does. */
export function createSpeaker(post: (message: object) => void): Speaker {
  const pressed = new Set<number>();
  let token = '';
  let request = 0;
  const send = (message: Sent) => {
    request += 1;
    if (!BY_ITSELF.includes(message.kind)) {
      pressed.add(request);
    }
    post({ ...message, token, request });
    return request;
  };
  return {
    open: (next) => {
      token = next;
    },
    wasPressed: (one) => pressed.delete(one),
    say: send,
    preview: (operation, input, graph) =>
      send({ kind: 'preview', operation, input, graph }),
    run: (operation, preview, choice) =>
      send({ kind: 'run', operation, preview, choice }),
  };
}
