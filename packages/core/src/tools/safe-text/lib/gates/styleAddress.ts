import type { Html } from '../../types/html';

/** Makes an address safe between the quotes of `url("")` in a style sheet, which knows no entities. */
export const styleAddress = (address: string): Html =>
  address.replace(
    /["'()\\<>\s]/g,
    (sign) => `%${sign.charCodeAt(0).toString(16).padStart(2, '0')}`,
  ) as Html;
