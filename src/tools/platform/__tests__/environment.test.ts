// filid:contract AC-platform-environment
import { describe, expect, it } from 'vitest';
import { envName } from '../lib/environment/envName';
import { envValue } from '../lib/environment/envValue';

describe('the names of variables', () => {
  it('are the same in any letters on Windows alone', () => {
    expect(envName('git_dir', 'windows')).toBe('GIT_DIR');
    expect(envName('git_dir', 'linux')).toBe('git_dir');
    expect(envName('git_dir', 'macos')).toBe('git_dir');
  });

  it('find a value in a copy of the environment', () => {
    const env = { Path: 'C:\\bin', other: 'x' };
    expect(envValue(env, 'PATH', 'windows')).toBe('C:\\bin');
    expect(envValue(env, 'PATH', 'linux')).toBeUndefined();
    expect(envValue({ PATH: '/bin' }, 'PATH', 'macos')).toBe('/bin');
    expect(envValue({}, 'PATH', 'windows')).toBeUndefined();
  });
});
