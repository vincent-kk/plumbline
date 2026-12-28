/** The systems that the product knows. */
export type SystemKind = 'macos' | 'linux' | 'windows';

/** The variables of a process, such as `process.env`. */
export type Environment = Readonly<Record<string, string | undefined>>;
