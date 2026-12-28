import {
  ENTERPRISE_API_PATH,
  GITHUB_API,
  TENANT_HOST,
  type ApiAddresses,
} from '../../constants/api';
import type { ApiHost } from '../../types/auth';

/**
 * The documented API addresses of a host, the only ones its token is sent to (card
 * `gh-10`).
 * @param api - The host, with a port other than the default one.
 */
export function apiAddresses({ host, kind }: ApiHost): ApiAddresses {
  if (kind === 'github') {
    return GITHUB_API;
  }
  return TENANT_HOST.test(host)
    ? { rest: `https://api.${host}`, graphql: `https://api.${host}/graphql` }
    : {
        rest: `https://${host}${ENTERPRISE_API_PATH.rest}`,
        graphql: `https://${host}${ENTERPRISE_API_PATH.graphql}`,
      };
}
