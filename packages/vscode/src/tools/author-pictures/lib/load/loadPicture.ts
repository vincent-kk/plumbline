import { readPicture, type ApiHost } from '@plumbline/core/tools/github';
import type { requestBytes } from '@plumbline/core/tools/https-request';
import { AUTHOR_PICTURE } from '../../constants/authorPicture';
import { PICTURE_HEADERS, PICTURE_LIMITS } from '../../constants/loading';
import { imageKind } from './imageKind';

/** How a picture is loaded. */
export interface PictureLoad {
  /** The hosts whose pictures may be asked for. */
  readonly hosts: readonly ApiHost[];
  /** Sends the request, which follows no redirect. */
  readonly request: typeof requestBytes;
  /** Ends the request. */
  readonly signal: AbortSignal;
}

/**
 * Loads the picture of an author. The request carries no token and no cookie, and a redirect is not followed, since it
 * could lead to any server.
 * @param address - One that `readPicture` gave; another one is not asked for.
 * @returns The image, embedded in a `data:` address, or `undefined` for any reason for which there is none.
 */
export async function loadPicture(
  address: string,
  { hosts, request, signal }: PictureLoad,
): Promise<string | undefined> {
  if (!hosts.some((host) => readPicture(address, host) === address)) {
    return undefined;
  }
  const { bytesMax, timeoutMs } = PICTURE_LIMITS;
  const response = await request(
    {
      method: 'GET',
      url: new URL(`${address}?s=${AUTHOR_PICTURE.dots}`),
      headers: PICTURE_HEADERS,
    },
    AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    bytesMax,
  ).catch(() => undefined);
  const kind = response?.status === 200 ? imageKind(response.body) : undefined;
  return (
    kind && `data:image/${kind};base64,${response?.body.toString('base64')}`
  );
}
