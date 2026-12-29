import type { ApiHost } from '@plumbline/core/tools/github';
import { PUBLIC_HOST } from '../../constants/github';

/** Tells which kind of server a host is: only one of them has the addresses of github.com. */
export const apiHostOf = (host: string): ApiHost => ({
  host,
  kind: host === PUBLIC_HOST ? 'github' : 'enterprise',
});
