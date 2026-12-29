/** What every GraphQL query of this module asks of a pull request; `readGraphqlPull` reads it. */
export const PULL_FIELDS =
  'number state title createdAt closedAt mergedAt baseRefName repository { nameWithOwner }';
