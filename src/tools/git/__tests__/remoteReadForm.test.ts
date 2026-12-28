// filid:contract AC-git-remote-read
import { describe, expect, it } from 'vitest';
import { PINNED_PREFIX } from '../constants/pinnedInvocation';
import { buildInvocation } from '../lib/invocation/buildInvocation';

describe('the read form of remote', () => {
  it('builds remote get-url', () => {
    expect(buildInvocation(['remote', 'get-url', 'origin'], {})).toEqual([
      ...PINNED_PREFIX,
      'remote',
      'get-url',
      'origin',
    ]);
  });

  it.each([
    [['remote']],
    [['remote', '-v']],
    [['remote', 'add', 'x', 'https://example.invalid/o/r']],
    [['remote', 'set-url', 'origin', 'https://example.invalid/o/r']],
    [['remote', 'update']],
    [['remote', '-v', 'get-url', 'origin']],
    [['remote', 'rename', 'get-url', 'origin']],
  ])('throws TypeError for any other remote call: %j', (args) => {
    expect(() => buildInvocation(args, {})).toThrow(
      new TypeError('git remote needs one of get-url right after it'),
    );
  });

  it('refuses the other calls also as a user action', () => {
    expect(() =>
      buildInvocation(['remote', 'remove', 'origin'], { userAction: true }),
    ).toThrow(TypeError);
  });
});
