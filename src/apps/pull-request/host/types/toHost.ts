import type { PullState, Verdict, Whose } from './toPage';

/** Everything the page may say. The host acts only on what it told the page before, and on nothing else in it. */
export type ToHost =
  /** The page can hear, also after VS Code made it anew. It is told everything then. */
  | { readonly kind: 'ready' }
  /** Asks for the next rows of the list. */
  | { readonly kind: 'more' }
  /** Has VS Code ask which repository to show. */
  | { readonly kind: 'repository' }
  /** Goes to the list. It asks for nothing. */
  | { readonly kind: 'back' }
  /** Opens the page of the pull request. */
  | { readonly kind: 'website' }
  /** Does everything again of which a failure is told. */
  | { readonly kind: 'retry' }
  | { readonly kind: 'signIn' }
  /** Asks for a list; no other message does. */
  | { readonly kind: 'list'; readonly whose: Whose; readonly state: PullState }
  /** Shows a pull request of the list beside it. */
  | { readonly kind: 'preview'; readonly number: number }
  /** Goes to its files. */
  | { readonly kind: 'start'; readonly number: number }
  /**
   * Checks out the branch of the pull request, or what was before, which counts only while the button offers just that.
   * `stop` ends a wait for the remote.
   */
  | {
      readonly kind: 'branch';
      /** The pull request whose page it was pressed in. The host can show another one by the time it hears it. */
      readonly number: number;
      readonly act: 'switch' | 'back' | 'stop';
    }
  /** Opens a link of the description. */
  | { readonly kind: 'link'; readonly address: string }
  /** Asks for the files of a commit, or of all changes when the id is empty. */
  | { readonly kind: 'commit'; readonly id: string }
  /** Turns a filter of the setting on or off. */
  | { readonly kind: 'hide'; readonly name: string; readonly isOn: boolean }
  | { readonly kind: 'viewMode'; readonly isList: boolean }
  /** Opens the comparison of a file; `of` is that of `files`. */
  | { readonly kind: 'open'; readonly of: string; readonly path: string }
  /**
   * Marks files as read or not. Nothing is sent by it. `head` is that of `files`: a tick is for the content that the user
   * saw, and is taken back when another one is read by now.
   */
  | {
      readonly kind: 'tick';
      readonly head: string;
      readonly paths: readonly string[];
      readonly isViewed: boolean;
    }
  /** Keeps what the form holds, at each change of it. `turn` is that of the last `draft` that the page was told. */
  | {
      readonly kind: 'draft';
      readonly turn: number;
      readonly verdict: Verdict;
      readonly message: string;
    }
  /** Sends the review that the form shows and everything that waits. The only message that writes to GitHub. */
  | { readonly kind: 'send'; readonly turn: number };
