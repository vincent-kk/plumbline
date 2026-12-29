/** How the server of a maker is asked. */
export interface KeyOptions {
  /** The API key of the user. */
  readonly key: string;
  /** Is told which model wrote, by the name that the server gives it. */
  readonly onModel?: (name: string) => void;
  /** Replaces the server of the maker by one on this machine; only for a test. */
  readonly server?: string;
  /** Replaces the time that an answer may take; only for a test. */
  readonly waitMs?: number;
}
