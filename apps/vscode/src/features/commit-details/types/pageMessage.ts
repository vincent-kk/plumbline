import type { ACTS } from '../piece/constants/acts';
import type { Html } from '@plumbline/core/tools/safe-text';

/** An act that the page may name. */
export type ActName = (typeof ACTS)[number];

/** What the page is told. */
export interface PageContent {
  readonly kind: 'show';
  /** Names what it is about; the page keeps its place while the key stays. */
  readonly key: string;
  readonly html: Html;
}

/** What the page says. */
export type PageMessage =
  | { readonly kind: 'ready' }
  | {
      readonly kind: 'act';
      readonly name: ActName;
      /** The key of the commit that was shown when it was pressed. */
      readonly key: string;
      /** Which of the commits that the message names, or of the pull requests. */
      readonly at?: number;
    };
