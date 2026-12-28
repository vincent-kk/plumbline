/** What a button beside a lasting notice does. */
export type StandingAct = 'resolve' | 'continue' | 'abort' | 'optimize';

/** Something that is so until the repository changes. */
export interface Standing {
  readonly tone: 'attention' | 'done' | 'failed';
  readonly text: string;
  readonly acts: readonly StandingAct[];
  /** The user may put it away. */
  readonly canClose: boolean;
}
