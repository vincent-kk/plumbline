import { BODY_BYTES_MAX } from '../constants/limits';
import {
  requestBytes,
  type ApiRequest,
  type BytesResponse,
} from './requestBytes';

/** A response whose body is text, read to its end. */
export interface ApiResponse extends Omit<BytesResponse, 'body'> {
  readonly body: string;
}

/**
 * Sends one request and reads the whole response as text.
 * @param signal - Destroys the connection of the request.
 * @returns The response, whatever its status.
 * @throws What `requestBytes` throws, with `BODY_BYTES_MAX` as the limit.
 */
export async function sendRequest(
  request: ApiRequest,
  signal: AbortSignal,
): Promise<ApiResponse> {
  const response = await requestBytes(request, signal, BODY_BYTES_MAX);
  return { ...response, body: response.body.toString('utf8') };
}
