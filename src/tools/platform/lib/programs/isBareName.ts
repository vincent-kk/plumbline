/** Tells a name that is looked up on the search path from a path. Git and settings write `/` on Windows too. */
export const isBareName = (file: string): boolean => !/[\\/]/.test(file);
