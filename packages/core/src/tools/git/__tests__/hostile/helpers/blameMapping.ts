/**
 * Expands every porcelain or incremental group header into one row per final line.
 *
 * @param output - Raw `git blame --porcelain` or `--incremental` output.
 */
export function blameMapping(output: Buffer): string {
  const groups: Array<{
    sha: string;
    original: number;
    final: number;
    count: number;
    path?: string;
  }> = [];
  const pathOf = new Map<string, string>();
  let current: (typeof groups)[number] | undefined;
  for (const line of output.toString('latin1').split('\n')) {
    const header = /^([0-9a-f]{40}) (\d+) (\d+) (\d+)$/.exec(line);
    if (header !== null) {
      current = {
        sha: header[1]!,
        original: Number(header[2]),
        final: Number(header[3]),
        count: Number(header[4]),
      };
      groups.push(current);
    } else if (line.startsWith('filename ') && current !== undefined) {
      current.path = line.slice('filename '.length);
      pathOf.set(current.sha, current.path);
    }
  }
  const rows: Array<{ final: number; text: string }> = [];
  for (const group of groups) {
    for (let offset = 0; offset < group.count; offset += 1) {
      const path = group.path ?? pathOf.get(group.sha);
      rows.push({
        final: group.final + offset,
        text: `${group.sha} ${group.original + offset} ${group.final + offset} ${path}`,
      });
    }
  }
  return rows
    .sort((a, b) => a.final - b.final)
    .map((row) => row.text)
    .join('\n');
}
