/** The endings of JavaScript. */
const SCRIPT = /\.[mc]?jsx?$/i;

/** Tells whether the compiler takes types from the comments of a file. In TypeScript they tell it none. */
export const hasTypesInComments = (name: string): boolean => SCRIPT.test(name);
