import type { Author } from '../../types/authorPicture';

/** Names an author in memory: by the host and the mail address. */
export const authorKey = ({ email, host }: Author): string =>
  `${host.host} ${email}`;
