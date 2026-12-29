/* global postMessage, addEventListener -- it runs in a worker of the measured page */
// Stands in for the extension in the measurement of the graph's page: a made-up repository, told in the order and in
// the pieces of the product. measureGraphPage.mjs bundles it. It runs beside the page, as the extension does, so that
// only what the page does itself takes time from its frames.
import { createRowTeller } from '#vscode/features/graph/host/lib/graph/createRowTeller';
import { busyRepository } from '../../preview/app/graph/data/busyRepository';
import { createGraphHost } from '../../preview/app/graph/host/createGraphHost';

/** The same present in every run, in Unix seconds. */
const NOW = 1_800_000_000;
/** What the row teller says itself, in the order of the product. */
const BY_TELLER = new Set(['rows', 'own', 'place', 'state']);

let host;
let graphs = 0;
const teller = createRowTeller(
  (message) => postMessage(message),
  () => (graphs += 1),
);
const tellState = (reading) => {
  const { count: graph, size } = teller.latest();
  postMessage({ kind: 'state', graph, state: { reading, rows: size() } });
};
/** Tells a whole graph, one piece after the other, and says at the end that it did. */
async function tell(messages, everyMs) {
  for (const message of messages) {
    if (message.kind === 'refs') {
      teller.onHead(message.refs.head);
    }
    if (!BY_TELLER.has(message.kind)) {
      postMessage(message);
    }
  }
  for (const { kind, piece } of messages) {
    if (kind === 'rows') {
      teller.onPiece(piece);
      tellState('reading');
      await new Promise((done) => setTimeout(done, everyMs));
    }
  }
  teller.onEnd();
  tellState('whole');
  postMessage({ kind: 'told' });
}

addEventListener('message', ({ data }) => {
  if (data.kind === 'begin') {
    const habits = { name: 'house', beside: 9, crosses: 0.03, left: 7 };
    const made = busyRepository({ ...habits, commits: data.commits }, NOW);
    host = createGraphHost(made, {}, NOW);
    void tell(host.answer({ kind: 'ready' }), 0);
  } else if (data.kind === 'read-again') {
    // Two commits came, so that every row is another one than before.
    void tell(host.tell('reload +2'), data.everyMs);
  } else if (data.kind === 'visible' || data.kind === 'details') {
    const { first, graph, kind, last = first } = data;
    const shown = teller.shown();
    const row = shown?.count === graph ? shown.row(first) : undefined;
    if (kind === 'visible' && row !== undefined) {
      teller.see(first, last);
    }
    host.answer(data).forEach((one) => postMessage({ ...one, graph }));
  }
});
