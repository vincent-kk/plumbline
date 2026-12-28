/**
 * How commits are sent to GitHub (card `prt-6`), by the kind of the host. The values of
 * github.com come from one run on 2026-12-22 with commits of cli/cli, as medians of a request:
 * one commit by REST 511 ms, or 570 ms with eight requests at once; by GraphQL 714 ms for 5
 * commits, 1,105 ms for 25 and 1,940 ms for 50, which saves 5 ms per commit over 25 and brings
 * the first answer 0.8 s later. No request failed. Enterprise was not measured.
 */
export const LOOKUP_LIMITS = {
  /** Up to this many commits are asked one by one, at once; more go in batches. */
  singles: { github: 1, enterprise: 5 },
  /** The commits of a host's first batch. */
  firstBatch: { github: 25, enterprise: 5 },
  /** The smallest size of a batch that is kept for a host after a heavier one failed. */
  smallestKept: { github: 5, enterprise: 1 },
} as const;
