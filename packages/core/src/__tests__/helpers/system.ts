// The one file of the tests that knows on which system they run. A test asks `needs` for what it needs instead.

/** The system, as Node names it. */
export const platform = process.platform;

/** Tells whether the tests run on Windows, where a program is a file of another kind. */
export const isWindows = (): boolean => platform === 'win32';
