/** How a program is found and started. */
export interface ProgramOptions {
  /** The environment to start from, such as `process.env`. */
  readonly environment: Readonly<Record<string, string | undefined>>;
  /** The path that the user named; nothing else is tried then. */
  readonly path?: string;
  /** Where to look after `PATH`; a test passes its own, never the machine's. */
  readonly fixedPaths: readonly string[];
  /** Is told whom the program asks, by the name that its settings have for them, before the text is given. */
  readonly onProvider?: (name: string) => void;
  /** Is told which model writes, by the name that the one who was asked gives it. */
  readonly onModel?: (name: string) => void;
  /** Replaces the time that an answer may take; only for a test. */
  readonly waitMs?: number;
}
