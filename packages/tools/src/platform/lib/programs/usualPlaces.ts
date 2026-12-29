import type { Environment, SystemKind } from '../../types/systemKind';
import { envValue } from '../environment/envValue';
import { pathOf } from '../paths/pathOf';

/** The programs that the product looks for besides git. */
export type KnownProgram = 'gh' | 'claude' | 'codex';

/** What the places depend on. */
export interface ProgramHost {
  readonly home: string;
  readonly env: Environment;
  readonly kind: SystemKind;
}

/**
 * Gives where installers put a program, for a VS Code that was started without the search path of the shell.
 * @returns Whole paths, the likeliest first. Nobody has looked whether a file is there.
 */
export function usualPlaces(
  program: KnownProgram,
  { home, env, kind }: ProgramHost,
): readonly string[] {
  const { join } = pathOf(kind);
  const ofUser = program === 'gh' ? [] : [join(home, '.local', 'bin', program)];
  if (kind === 'macos') {
    return [
      `/opt/homebrew/bin/${program}`,
      `/usr/local/bin/${program}`,
      ...ofUser,
    ];
  }
  if (kind === 'linux') {
    return [
      ...[`/usr/bin/${program}`, `/usr/local/bin/${program}`, ...ofUser],
      `/home/linuxbrew/.linuxbrew/bin/${program}`,
    ];
  }
  const below = (variable: string, ...parts: string[]) => {
    const folder = envValue(env, variable, kind);
    return folder ? [join(folder, ...parts)] : [];
  };
  return [
    ...(program === 'gh'
      ? below('ProgramFiles', 'GitHub CLI', 'gh.exe')
      : [
          ...(program === 'codex'
            ? below('LOCALAPPDATA', 'Programs/OpenAI/Codex/bin/codex.exe')
            : []),
          ...ofUser.map((file) => `${file}.exe`),
          ...below('APPDATA', 'npm', `${program}.cmd`),
          ...below('LOCALAPPDATA', 'pnpm', `${program}.cmd`),
        ]),
    ...below('LOCALAPPDATA', 'Microsoft', 'WinGet', 'Links', `${program}.exe`),
    join(home, 'scoop', 'shims', `${program}.exe`),
  ];
}
