// filid:contract AC-text-model-addresses
import { expect, it, vi } from 'vitest';
import { sendRequest } from '#core/tools/https-request';
import { createAnthropicModel } from '../lib/anthropic/createAnthropicModel';
import { createOpenaiModel } from '../lib/openai/createOpenaiModel';
import { never } from './helpers/fakeProgram';
import { KEY } from './helpers/fakeServer';

vi.mock('#core/tools/https-request', () => ({
  sendRequest: vi.fn(async () => ({ status: 500, headers: {}, body: '' })),
}));

it.each([
  ['https://api.anthropic.com', createAnthropicModel],
  ['https://api.openai.com', createOpenaiModel],
])('asks %s and nobody else', async (origin, create) => {
  const sent = vi.mocked(sendRequest);
  sent.mockClear();
  const model = create({ key: KEY });
  await model.models(never);
  await model.write(
    { model: 'whole-name-1x', instructions: '', text: '' },
    never,
  );
  expect(sent.mock.calls.map(([{ url }]) => url.origin)).toEqual([
    ...[origin, origin],
  ]);
});
