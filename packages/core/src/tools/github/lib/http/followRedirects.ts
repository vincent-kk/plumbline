import { HTTP_LIMITS } from '../../constants/api';
import {
  sendRequest,
  type ApiRequest,
  type ApiResponse,
} from '#core/tools/https-request';

/** The statuses GitHub documents for a moved resource. */
const REDIRECTS: readonly number[] = [301, 302, 307, 308];

/** The ones after which a request with a body is sent again as it was. */
const KEEPS_METHOD: readonly number[] = [307, 308];

/** Where a redirect leads, when the request may follow it with its token. */
function sameServerTarget(
  { url, method }: ApiRequest,
  { status, headers }: ApiResponse,
): URL | undefined {
  const followed = method === 'GET' ? REDIRECTS : KEEPS_METHOD;
  const target =
    followed.includes(status) && headers.location !== undefined
      ? URL.parse(headers.location, url.href)
      : null;
  return target?.origin === url.origin ? target : undefined;
}

/**
 * Sends a request and follows its redirects while they stay on the same server: same
 * scheme, host and port (card `gh-10`). The request carries a token, so a redirect to any
 * other server is not followed; its response is the answer.
 * @returns The first response that is not followed.
 * @throws What `sendRequest` throws.
 */
export async function followRedirects(
  request: ApiRequest,
  signal: AbortSignal,
): Promise<ApiResponse> {
  let current = request;
  let response = await sendRequest(current, signal);
  for (let followed = 0; followed < HTTP_LIMITS.redirects; followed++) {
    const target = sameServerTarget(current, response);
    if (target === undefined) {
      return response;
    }
    current = { ...current, url: target };
    response = await sendRequest(current, signal);
  }
  return response;
}
