import * as fs from 'node:fs';
import * as path from 'node:path';
import { installedPath } from './installedPath';
import { isWindows } from './system';

/** The Node that runs the scripts. In a window this process is VS Code, so the script that opened the window names one. */
const node = () => process.env.PLUMBLINE_TEST_NODE ?? process.execPath;

/** Writes a path as one word for the shell of macOS and Linux. */
const quoted = (file: string) => `'${file.replaceAll("'", String.raw`'\''`)}'`;

/**
 * Gives the `.cmd` that npm writes for a script on Windows, but with the path of this Node. The search path of a test cannot
 * lead to one: npm puts the real `claude.cmd` and `codex.cmd` into the folder of Node.
 */
const shimOf = (script: string) =>
  [
    ...['@ECHO off', 'SETLOCAL', 'SET dp0=%~dp0'],
    `"${node()}"  "%dp0%\\${path.basename(script)}" %*`,
    '',
  ].join('\r\n');

/** How many were written. Each has a file of its own, since Node reads it some time after the program was started. */
let scripts = 0;

/**
 * Installs a made-up program that the product can start on every system. To who starts it, it is one process, which gets the
 * arguments and pipes as they are given. A program that git starts, such as a hook, needs none of this: git has a shell of its
 * own on every system.
 * @param file - Its path without an ending; the folder is made. A program that is there does the new thing from its next start on.
 * @param body - A script for Node (CommonJS). It has `args`, the arguments; `self`, the path that is given back; and `fs`.
 * @returns The path of the file that is started, with the ending of the system.
 */
export function installProgram(file: string, body: string): string {
  const script = `${file}.${(scripts += 1)}.cjs`;
  const installed = installedPath(file);
  const start = isWindows()
    ? shimOf(script)
    : `#!/bin/sh\nexec ${quoted(node())} ${quoted(script)} "$@"\n`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    script,
    `const fs = require('node:fs');
const args = process.argv.slice(2);
const self = ${JSON.stringify(installed)};
${body}
`,
  );
  fs.writeFileSync(installed, start, { mode: 0o755 });
  return installed;
}
