// filid:contract AC-page-kit-folders
import { describe, expect, it } from 'vitest';
import { fileTree } from '../lib/fileTree';
import type { FileNode } from '../types/fileNode';

const at = (path: string) => ({ path });

/** The rows as a text, the ones in a folder two spaces to the right. */
const drawn = (
  nodes: readonly FileNode<{ readonly path: string }>[],
  left = '',
): string[] =>
  nodes.flatMap((node) => [
    left + node.name,
    ...('children' in node ? drawn(node.children, `${left}  `) : []),
  ]);

describe('the folders of the changed files', () => {
  it('come first and by name, and one alone in another shares its row', () => {
    const paths = ['z.md', 'src/b/c/2.ts', 'src/b/c/1.ts', 'doc/a.md', 'a.md'];
    expect(drawn(fileTree(paths.map((path) => at(path))))).toEqual([
      ...['doc', '  a.md'],
      ...['src/b/c', '  2.ts', '  1.ts'],
      ...['z.md', 'a.md'],
    ]);
    // A name of line ends alone would leave a row without a text.
    expect(drawn(fileTree([at('\n'), at('\n/a')]))).toEqual([
      ...['?', '  a', '?'],
    ]);
    expect(drawn(fileTree([at('a/b/1'), at('a/2')]))).toEqual([
      ...['a', '  b', '    1', '  2'],
    ]);
  });

  it('have a row each where the user turned the shared ones off', () => {
    const view = { isList: false, isCompact: false };
    expect(drawn(fileTree([at('a/b/c/1'), at('a/b/c/2')], view))).toEqual([
      ...['a', '  b', '    c', '      1', '      2'],
    ]);
  });

  it('are none in a list, where the files stay as they came', () => {
    const files = [at('z.md'), at('src/b/c/2.ts'), at('a\n/1.ts')];
    const view = { isList: true, isCompact: true };
    expect(fileTree(files, view)).toEqual([
      { name: 'z.md', folder: '', file: files[0] },
      { name: '2.ts', folder: 'src/b/c', file: files[1] },
      { name: '1.ts', folder: 'a', file: files[2] },
    ]);
  });
});
