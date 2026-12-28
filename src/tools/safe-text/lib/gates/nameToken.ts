import type { Html } from '../../types/html';

/** Makes a name safe as a class: nothing but letters, digits and hyphens is kept. */
export const nameToken = (name: string): Html =>
  name.replace(/[^\w-]/g, '') as Html;
