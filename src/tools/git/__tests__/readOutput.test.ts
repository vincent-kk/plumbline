// filid:contract AC-git-output
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { readOutput } from '../lib/process/readOutput';

describe('readOutput', () => {
  it('collects every chunk of a stream that ends', async () => {
    const result = await readOutput(
      Readable.from([Buffer.from('ab'), Buffer.from('c')]),
    );
    expect(result.ok && Buffer.from(result.value).toString()).toBe('abc');
  });

  it('returns output-failed with the error code when the stream fails', async () => {
    const failing = new Readable({ read() {} });
    setImmediate(() =>
      failing.destroy(
        Object.assign(new Error('broken pipe'), { code: 'EPIPE' }),
      ),
    );
    expect(await readOutput(failing)).toEqual({
      ok: false,
      error: { kind: 'output-failed', code: 'EPIPE' },
    });
  });

  it('uses EIO when the stream error has no code', async () => {
    const failing = new Readable({ read() {} });
    setImmediate(() => failing.destroy(new Error('no code')));
    expect(await readOutput(failing)).toEqual({
      ok: false,
      error: { kind: 'output-failed', code: 'EIO' },
    });
  });
});
