import * as fs from 'node:fs';

/** One object of a heap. */
export interface HeapObject {
  /** The same in every snapshot of one process. */
  readonly id: number;
  /** Its class, or what V8 calls it. */
  readonly name: string;
  readonly bytes: number;
}

/** A heap snapshot of V8, as far as it is asked here. */
export interface Heap {
  readonly count: number;
  object(at: number): HeapObject;
  /** Names what holds an object, from the outside in, or gives nothing when only a weak reference does. */
  holders(at: number): readonly string[] | undefined;
}

/** What V8 writes. The nodes and the edges are flat lists of numbers, whose order `meta` names. */
interface Written {
  readonly snapshot: {
    readonly meta: {
      readonly node_fields: readonly string[];
      readonly node_types: readonly [readonly string[]];
      readonly edge_fields: readonly string[];
      readonly edge_types: readonly [readonly string[]];
    };
  };
  readonly nodes: readonly number[];
  readonly edges: readonly number[];
  readonly strings: readonly string[];
}

const NOBODY = -1;
/** V8 makes a thing of its own for each text and number; their class tells nothing. */
const UNNAMED = new Set(['string', 'concatenated string', 'sliced string']);

/** Finds for each node the first one that holds it, nearest to the roots; a weak reference holds nothing. */
function firstHolders(written: Written) {
  const { nodes, edges } = written;
  const { node_fields, edge_fields, edge_types } = written.snapshot.meta;
  const nodeSize = node_fields.length;
  const edgeSize = edge_fields.length;
  const countAt = node_fields.indexOf('edge_count');
  const count = nodes.length / nodeSize;
  const firstEdge = new Uint32Array(count + 1);
  for (let node = 0; node < count; node++) {
    firstEdge[node + 1] =
      (firstEdge[node] ?? 0) + (nodes[node * nodeSize + countAt] ?? 0);
  }
  const weak = edge_types[0].indexOf('weak');
  const holder = new Int32Array(count).fill(NOBODY);
  const by = new Int32Array(count);
  const queue = new Uint32Array(count);
  let end = 1;
  for (let next = 0; next < end; next++) {
    const node = queue[next] ?? 0;
    for (
      let edge = firstEdge[node] ?? 0;
      edge < (firstEdge[node + 1] ?? 0);
      edge++
    ) {
      const at = edge * edgeSize;
      const to = (edges[at + 2] ?? 0) / nodeSize;
      if (edges[at] !== weak && to !== 0 && holder[to] === NOBODY) {
        holder[to] = node;
        by[to] = at;
        queue[end++] = to;
      }
    }
  }
  return { count, nodeSize, holder, by };
}

/** Reads a file that `v8.writeHeapSnapshot` wrote. */
export function readHeap(file: string): Heap {
  const written: Written = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { nodes, edges, strings } = written;
  const { node_fields, node_types, edge_types } = written.snapshot.meta;
  const [typeAt, nameAt, idAt, bytesAt] = [
    ...['type', 'name', 'id', 'self_size'],
  ].map((field) => node_fields.indexOf(field)) as [
    number,
    number,
    number,
    number,
  ];
  const { count, nodeSize, holder, by } = firstHolders(written);
  const object = (at: number): HeapObject => {
    const from = at * nodeSize;
    const type = node_types[0][nodes[from + typeAt] ?? 0] ?? '';
    const name = strings[nodes[from + nameAt] ?? 0] ?? '';
    return {
      id: nodes[from + idAt] ?? 0,
      name: UNNAMED.has(type)
        ? '(string)'
        : type === 'object'
          ? name
          : `(${type}) ${type === 'closure' ? name : ''}`.trim(),
      bytes: nodes[from + bytesAt] ?? 0,
    };
  };
  const edgeName = (at: number) => {
    const type = edge_types[0][edges[at] ?? 0];
    const named = edges[at + 1] ?? 0;
    // Those two are told by a number, which differs for each of many alike.
    return type === 'element' || type === 'hidden'
      ? '[]'
      : `.${strings[named] ?? ''}`;
  };
  return {
    ...{ count, object },
    holders: (at) => {
      if (holder[at] === NOBODY) {
        return undefined;
      }
      const path: string[] = [];
      for (let node = at; node > 0; node = holder[node] ?? 0) {
        path.push(
          `${object(holder[node] ?? 0).name}${edgeName(by[node] ?? 0)}`,
        );
      }
      return path.reverse();
    },
  };
}
