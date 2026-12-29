import * as fs from 'node:fs';
import * as path from 'node:path';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import type { BaseRepository } from './baseRepository';
import { fileText } from './fileText';
import type { HostileSettings } from './hostileSettings';
import { numberedLines } from './numberedLines';

/**
 * The 15 rows: 14 variables alone (the `GIT_CONFIG_COUNT` set of five counts once) and all
 * 18 together.
 */
export const HOSTILE_VARIABLE_ROWS: readonly string[] = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_CEILING_DIRECTORIES',
  'GIT_REPLACE_REF_BASE',
  'GIT_GRAFT_FILE',
  'GIT_SHALLOW_FILE',
  'GIT_COMMON_DIR',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_DIFF_OPTS',
  'GIT_EXTERNAL_DIFF',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'GIT_ATTR_SOURCE',
  'ALL',
];

/** The hostile `GIT_*` variables, built for one repository. */
export interface HostileEnvironment {
  /** All 18 variables with their values. */
  readonly vars: Readonly<Record<string, string>>;
  /** Variable names by row label of {@link HOSTILE_VARIABLE_ROWS}. */
  readonly groups: ReadonlyMap<string, readonly string[]>;
  /** Removes the other repository and the graft and shallow files. */
  dispose(): void;
}

/**
 * Builds the other repository and files the hostile variables point at, and adds the
 * replace graft c4 → c1 to `base` that `GIT_REPLACE_REF_BASE` could re-expose.
 *
 * @param base - The repository under test; its replace refs are modified.
 */
export function hostileEnvironment(
  base: BaseRepository,
  settings: HostileSettings,
): HostileEnvironment {
  const { repository, commits } = base;
  const other = TestRepository.create();
  other.write('F', fileText(numberedLines('other')));
  other.write('U', fileText(numberedLines('u')));
  other.commit('o1 other repository');
  other.write('F', fileText(numberedLines('other'), { 5: 'o2 5' }));
  other.commit('o2 edit F 5');
  const files = other.sibling('files');
  fs.mkdirSync(files);
  const graftFile = path.join(files, 'graft-file');
  fs.writeFileSync(graftFile, `${commits.c4} ${commits.c1}\n`);
  const shallowFile = path.join(files, 'shallow-file');
  fs.writeFileSync(shallowFile, `${commits.c4}\n`);
  repository.run(['replace', '--graft', commits.c4, commits.c1]);

  const otherGit = path.join(other.root, '.git');
  const vars: Record<string, string> = {
    GIT_DIR: otherGit,
    GIT_WORK_TREE: other.root,
    GIT_INDEX_FILE: path.join(files, 'no-such-index'),
    GIT_CEILING_DIRECTORIES: path.dirname(repository.root),
    GIT_REPLACE_REF_BASE: 'refs/replace/',
    GIT_GRAFT_FILE: graftFile,
    GIT_SHALLOW_FILE: shallowFile,
    GIT_COMMON_DIR: otherGit,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(otherGit, 'objects'),
    GIT_DIFF_OPTS: '--unified=0',
    GIT_EXTERNAL_DIFF: 'false',
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: 'mailmap.file',
    GIT_CONFIG_VALUE_0: settings.mailmap,
    GIT_CONFIG_KEY_1: 'diff.indentHeuristic',
    GIT_CONFIG_VALUE_1: 'false',
    GIT_CONFIG_PARAMETERS: `'mailmap.file'='${settings.mailmap}'`,
    GIT_ATTR_SOURCE: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
  };
  const configCount = [
    'GIT_CONFIG_COUNT',
    'GIT_CONFIG_KEY_0',
    'GIT_CONFIG_VALUE_0',
    'GIT_CONFIG_KEY_1',
    'GIT_CONFIG_VALUE_1',
  ];
  const groups = new Map<string, readonly string[]>(
    HOSTILE_VARIABLE_ROWS.map((label) => [
      label,
      label === 'ALL'
        ? Object.keys(vars)
        : label === 'GIT_CONFIG_COUNT'
          ? configCount
          : [label],
    ]),
  );
  return { vars, groups, dispose: () => other.dispose() };
}
