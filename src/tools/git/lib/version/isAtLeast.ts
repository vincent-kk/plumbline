import type { GitVersion } from './parseGitVersion';

/** @returns Whether a release is the same as another one or later. */
export function isAtLeast(version: GitVersion, least: GitVersion): boolean {
  const order = [
    version.major - least.major,
    version.minor - least.minor,
    version.patch - least.patch,
  ];
  return (order.find((difference) => difference !== 0) ?? 0) >= 0;
}
