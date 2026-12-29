import { spawnSync } from 'node:child_process';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { F_EDITS } from './baseRepository';
import { baseSubject } from './baseSubject';
import type { Change } from './changeBetween';
import { fileText } from './fileText';
import type { HostileSettings } from './hostileSettings';
import { numberedLines } from './numberedLines';
import { reformattedSubject } from './reformattedSubject';
import { setHostileConfig as setConfig } from './setHostileConfig';
import { twoVersionSubject } from './twoVersionSubject';

/** Where an event's hostile keys go: the repository configuration, or a global file. */
export type Pass = 'repo' | 'global';

/** The repository an event acts on and the file the test blames. */
export interface EventSubject {
  readonly repository: TestRepository;
  readonly file: string;
  /** Commit id set by builders that add a reformatting commit. */
  readonly reformat?: string;
  /** Removes everything that was created. */
  dispose(): void;
}

/** One event that may change how git blames. */
export interface HostileEvent {
  readonly name: string;
  build(): EventSubject;
  /** Performs the event: files and refs always, configuration keys only in the repo pass. */
  apply(subject: EventSubject, pass: Pass, settings: HostileSettings): void;
  /** An allowed cause of a mapping change (card `git-9`): the mapping and the key must change. */
  readonly allowed?: true;
  /**
   * How a plain `git blame` changes under the event, by pass; shows the event is in
   * effect. The global pass has all 22 keys active at once, so its value can reflect a
   * key other than the event's own (displayOnly changes bytes only there).
   */
  readonly control: Readonly<Record<Pass, Change>>;
}

/** Edits that divide blame between diff.algorithm=myers and histogram (found by search). */
const ALGORITHM_OLD = ['x', '}', 'a', 'c', 'c', '{', 'x', 'a', '}', 'b'];
const ALGORITHM_NEW = [
  'x',
  '}',
  'b',
  'a',
  'a',
  '{',
  'c',
  'c',
  '{',
  'x',
  'a',
  '}',
  'b',
];
/** Edits that divide blame between diff.indentHeuristic true and false (found by search). */
const INDENT_OLD = ['  a', '}', '', '  }', '  a', 'f {', '}', '  b'];
const INDENT_NEW = [
  '  a',
  '}',
  '',
  '  }',
  '  a',
  'f {',
  '  a',
  '}',
  '',
  'f {',
  '}',
  '  b',
];

/** Asks the installed git, which came to read `diff.algorithm` for blame together with the option. */
function blameHasAlgorithms(): boolean {
  const usage = spawnSync('git', ['blame', '-h'], { encoding: 'utf8' });
  return `${usage.stdout}${usage.stderr}`.includes('--diff-algorithm');
}

/** The 13 events. */
export const HOSTILE_EVENTS: readonly HostileEvent[] = [
  {
    name: 'unshallow',
    build: () => {
      const source = baseSubject();
      source.repository.write(
        'F',
        fileText(numberedLines(), { ...F_EDITS, 35: 'c6 35' }),
      );
      source.repository.commit('c6 edit F 35');
      source.repository.run([
        'clone',
        '-q',
        '--depth',
        '2',
        `file://${source.repository.root}`,
        source.repository.sibling('shallow'),
      ]);
      return {
        repository: source.repository.adopt('shallow'),
        file: 'F',
        dispose: source.dispose,
      };
    },
    apply: (subject) => {
      subject.repository.run(['fetch', '-q', '--unshallow']);
    },
    allowed: true,
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'replace',
    build: baseSubject,
    apply: ({ repository }) => {
      const c2 = repository.text(['rev-parse', 'HEAD~3']);
      const c1 = repository.text(['rev-parse', 'HEAD~4']);
      const blob = repository.text(['hash-object', '-w', '--stdin'], {
        input: fileText(numberedLines(), { 5: 'replaced 5' }),
      });
      const entries = repository
        .text(['ls-tree', c2])
        .split('\n')
        .map((entry) =>
          entry.endsWith('\tF')
            ? entry.replace(/blob [0-9a-f]+/, `blob ${blob}`)
            : entry,
        );
      const tree = repository.text(['mktree'], {
        input: `${entries.join('\n')}\n`,
      });
      repository.tick();
      const copy = repository.text([
        'commit-tree',
        tree,
        '-p',
        c1,
        '-m',
        'c2 replacement copy',
      ]);
      repository.run(['replace', c2, copy]);
    },
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'graft',
    build: baseSubject,
    apply: ({ repository }) => {
      repository.run([
        'replace',
        '--graft',
        repository.text(['rev-parse', 'HEAD~1']),
        repository.text(['rev-parse', 'HEAD~4']),
      ]);
    },
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'ignoreRevsFile',
    build: reformattedSubject,
    apply: (subject, pass) => {
      subject.repository.write(
        '.git-blame-ignore-revs',
        `${subject.reformat}\n`,
      );
      setConfig(subject, pass, {
        'blame.ignoreRevsFile': '.git-blame-ignore-revs',
      });
    },
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'mailmap',
    build: baseSubject,
    apply: (subject, pass, settings) => {
      subject.repository.write(
        '.mailmap',
        'Worktree Mapped <wt@example.invalid> <author@example.invalid>\n',
      );
      setConfig(subject, pass, {
        'mailmap.file': settings.mailmap,
        'log.mailmap': 'true',
      });
    },
    control: { repo: 'bytes', global: 'bytes' },
  },
  {
    name: 'diffAlgorithm',
    build: () => twoVersionSubject(ALGORITHM_OLD, ALGORITHM_NEW),
    apply: (subject, pass) =>
      setConfig(subject, pass, { 'diff.algorithm': 'histogram' }),
    // A git whose blame has no such option of its own always uses myers, whatever the setting says.
    control: blameHasAlgorithms()
      ? { repo: 'mapping', global: 'mapping' }
      : { repo: 'none', global: 'bytes' },
  },
  {
    name: 'indentHeuristic',
    build: () => twoVersionSubject(INDENT_OLD, INDENT_NEW),
    apply: (subject, pass) =>
      setConfig(subject, pass, { 'diff.indentHeuristic': 'false' }),
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'quotePath',
    build: () => {
      const repository = TestRepository.create();
      repository.write('ü-name.txt', fileText(numberedLines()));
      repository.commit('c1 add');
      repository.write('ü-name.txt', fileText(numberedLines(), { 3: 'c2 3' }));
      repository.commit('c2 edit');
      return {
        repository,
        file: 'ü-name.txt',
        dispose: () => repository.dispose(),
      };
    },
    apply: (subject, pass) =>
      setConfig(subject, pass, { 'core.quotePath': 'false' }),
    // Unpinned porcelain quotes the non-ASCII original path by default, so the path field changes.
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'showRoot',
    build: baseSubject,
    apply: (subject, pass) =>
      setConfig(subject, pass, { 'blame.showRoot': 'true' }),
    control: { repo: 'bytes', global: 'bytes' },
  },
  {
    name: 'markIgnoredLines',
    build: reformattedSubject,
    apply: (subject, pass) => {
      subject.repository.write(
        '.git-blame-ignore-revs',
        `${subject.reformat}\n`,
      );
      setConfig(subject, pass, {
        'blame.ignoreRevsFile': '.git-blame-ignore-revs',
        'blame.markIgnoredLines': 'false',
        'blame.markUnblamableLines': 'false',
      });
    },
    control: { repo: 'mapping', global: 'mapping' },
  },
  {
    name: 'logOutputEncoding',
    build: () => {
      const subject = baseSubject();
      subject.repository.write(
        'F',
        fileText(numberedLines(), { ...F_EDITS, 33: 'c6 33' }),
      );
      subject.repository.commit('c6 édition ligne 33', {
        GIT_AUTHOR_NAME: 'Auteur Éé',
      });
      return subject;
    },
    apply: (subject, pass) =>
      setConfig(subject, pass, { 'i18n.logOutputEncoding': 'ISO-8859-1' }),
    control: { repo: 'bytes', global: 'bytes' },
  },
  {
    name: 'textconv',
    build: baseSubject,
    apply: (subject, pass, settings) => {
      subject.repository.write('.gitattributes', 'F diff=up\n');
      setConfig(subject, pass, {
        'diff.up.textconv': settings.keys['diff.up.textconv']!,
      });
    },
    control: { repo: 'bytes', global: 'bytes' },
  },
  {
    name: 'displayOnly',
    build: baseSubject,
    apply: (subject, pass) =>
      setConfig(subject, pass, {
        'color.ui': 'always',
        'blame.coloring': 'highlightRecent',
        'color.blame.highlightRecent': 'blue,12 month ago,white',
        'log.showSignature': 'true',
        'core.pager': 'less',
        'blame.date': 'iso',
      }),
    control: { repo: 'none', global: 'bytes' },
  },
];
