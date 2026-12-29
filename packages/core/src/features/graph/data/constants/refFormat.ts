/** What `for-each-ref` prints of a reference; `parseRefRows` reads them in this order. */
const FIELDS = [
  '%(refname)',
  '%(objecttype)',
  '%(objectname)',
  '%(*objecttype)',
  '%(*objectname)',
  '%(committerdate:unix)',
  '%(upstream)',
  '%(upstream:remotename)',
  '%(upstream:remoteref)',
  '%(push)',
  '%(push:remotename)',
  '%(push:remoteref)',
  '%(symref)',
  '%(HEAD)',
  '%(worktreepath)',
];

export const REF_FIELD_COUNT = FIELDS.length;

/** The option that prints every field with a NUL after it; a path may hold a line end. */
export const REF_FORMAT = `--format=${FIELDS.map((field) => `${field}%00`).join('')}`;
