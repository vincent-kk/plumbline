import type { BlameError, BlameGroup } from '@plumbline/tools/blame-engine';
import type {
  CommitFiles,
  LineDiff,
  LineHistory,
} from '@plumbline/tools/blame-engine/history';
import type { GitError } from '@plumbline/tools/git';
import type { CodeLensForm } from '#vscode/features/code-lens/constants/codeLens';
import type { FileBlameStyle } from '#vscode/features/blame/constants/fileBlame';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import type { CastName } from './cast';

/** Lines in a row that one commit changed last; the last row takes the rest of the file. */
export interface Row {
  readonly of: CastName | 'uncommitted';
  readonly lines?: number;
  /** What else blame says of them, such as `boundary`. */
  readonly more?: Partial<BlameGroup>;
}

/** What the fakes behind the lenses answer in one scene. */
export interface World {
  /** What the commits of the scene changed; the lean file alone when omitted. */
  readonly files?: Partial<CommitFiles>;
  readonly rows: readonly Row[];
  /** Gives a file of a commit that is none of the lenses; those of a pull request, which has its own. */
  readonly contentAt?: (
    commit: string,
    path: string,
  ) => string | Uint8Array | undefined;
  /** How the blame arrives; at once when omitted. */
  readonly arrives?: 'never' | 'first-row-only';
  /** Whether git, which has no history of the file then, neither tracks nor ignores it. */
  readonly isUntracked?: true;
  /** The failure that comes instead of a blame. */
  readonly failure?: BlameError;
  /** Why git cannot be used at all. */
  readonly git?: GitError;
  /** What the fetch of a partial clone does; it ends well when omitted. */
  readonly fetch?: 'never-ends' | 'fails';
  readonly ignoreFile?: 'applied' | 'invalid';
  /** What is known about the pull request of every commit. */
  readonly pull?: PullTrace;
  /** The pull requests of single commits, which win over `pull`. */
  readonly pullOf?: Partial<Readonly<Record<CastName, PullTrace>>>;
  /** The commit at which a shallow clone ends; the clone is whole when omitted. */
  readonly cloneEnd?: CastName;
  /** The pages of the repositories the remotes name. */
  readonly repositoryUrls?: readonly string[];
  /** The address of the picture of every author, one of those in `pictures.ts`. */
  readonly picture?: string;
  /** The commits whose authors have it; all when omitted. */
  readonly pictureOf?: readonly CastName[];
  /** Those of single commits, which win over `picture`. */
  readonly picturesOf?: Partial<Readonly<Record<CastName, string>>>;
  /** What the cursor's line was before and after its commit, when it is another than usual. */
  readonly lineDiff?: LineDiff;
  readonly userEmail?: string;
  /** Commits in the history of the file; those of `rows` when omitted. */
  readonly history?: number;
  /** Set when only a fetch tells the oldest commit of the file's history; `fetch` says how that ends. */
  readonly isHistoryPartial?: true;
  /** The history of the cursor's line; that of the file when omitted. */
  readonly lineHistory?: LineHistory;
  /** Set when no line of a function is committed. */
  readonly isNew?: boolean;
  /** Whether an opened commit is larger than the limit. */
  readonly isCommitCut?: boolean;
  /** These win over the settings of the window. */
  readonly codeLens?: {
    readonly enabled: boolean;
    readonly form: CodeLensForm;
  };
  readonly fileBlameStyle?: FileBlameStyle;
}
