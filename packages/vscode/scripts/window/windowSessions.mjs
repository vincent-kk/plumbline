// Opens windows of VS Code that run a suite, for the checks and for the measurements. Whoever calls it has built
// dist/extension.js and the suite before.
import { downloadAndUnzipVSCode } from '@vscode/test-electron';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { refuseSandbox } from './refuseSandbox.mjs';
import { endWindows, runWindow } from './runWindow.mjs';
import { VSCODE_VERSION } from '../vscodeBuild.mjs';

/**
 * Keeps a covered or unfocused test window drawing at full speed. Chromium slows such a
 * window's timers to one a second and may stop its frames, so the editor would resolve
 * visible code lenses late or never, depending on what else is on the screen.
 */
const DRAW_WHEN_COVERED = [
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling',
];
/**
 * Keeps the test windows off the screen on macOS, where each would come to the front and
 * take the keyboard focus from whoever works on the machine. VS Code honors it only with
 * --extensionTestsPath. In a hidden window
 * `window.state.focused` is false and commands that need the keyboard focus do nothing.
 * Linux runs under a virtual display instead.
 */
const HIDE_WINDOW = process.platform === 'darwin' ? ['--hidden-window'] : [];

/**
 * Prepares what the windows of one script share. All they write goes into one temporary folder, which is removed when
 * the script ends, and a signal closes the windows first.
 *
 * @param {object} options - `root` for the folder of the extension, `suite` for the bundle that the windows run,
 *   `crashFolder` for the records of crashes, which is emptied, and `isShown` to have the windows on the screen.
 * @throws {Error} In a sandbox, before anything is made or downloaded.
 */
export async function openSessions({
  root,
  suite,
  crashFolder,
  isShown = false,
}) {
  refuseSandbox(process.env);
  /**
   * The temporary folder of this run, for the script, VS Code and the checks in its windows. It goes
   * when this process does, since a stopped window leaves what its checks made. VS Code puts sockets
   * here, whose paths must stay under 104 bytes, so it is not in the long one of macOS. On Windows, where they are no
   * files, it is in that of the user, by its long name.
   */
  const parent = process.platform === 'win32' ? os.tmpdir() : '/tmp';
  const temporary = fs.realpathSync.native(
    fs.mkdtempSync(path.join(parent, 'plw-')),
  );
  for (const name of ['TMPDIR', 'TEMP', 'TMP']) {
    process.env[name] = temporary;
  }
  process.on('exit', () =>
    fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5 }),
  );
  /** Makes a folder in it. */
  function temporaryFolder(prefix) {
    return fs.mkdtempSync(path.join(temporary, prefix));
  }
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGHUP', 129],
    ['SIGTERM', 143],
  ]) {
    process.on(signal, () => void endWindows().then(() => process.exit(code)));
  }

  /** How many windows stayed open although their extension host had ended. */
  let closedByForce = 0;
  fs.rmSync(crashFolder, { recursive: true, force: true });
  const logsPath = temporaryFolder('plumbline-vscode-logs-');
  const program = await downloadAndUnzipVSCode({ version: VSCODE_VERSION });
  /**
   * Runs the suite in a window of VS Code.
   *
   * @param name - Names the folder of its logs, which no other window writes into.
   * @param launchArgs - What this session adds to the arguments of every window.
   * @param env - What it adds to the environment.
   * @param limits - Other times than those of `runWindow`.
   */
  async function runSession(name, launchArgs, env, limits = {}) {
    const logs = path.join(logsPath, name);
    const args = [
      ...DRAW_WHEN_COVERED,
      ...(isShown ? [] : HIDE_WINDOW),
      ...launchArgs,
      `--logsPath=${logs}`,
      // A test window needs no protection from its own content, and must not change meanwhile.
      ...['--no-sandbox', '--disable-gpu-sandbox', '--disable-updates'],
      ...['--skip-welcome', '--skip-release-notes', '--no-cached-data'],
      // The script's environment is all a test may depend on. VS Code would else start a login shell for
      // the user's own, in a group that no stop reaches.
      '--force-disable-user-env',
      ...['--disable-workspace-trust', `--extensionTestsPath=${suite}`],
      ...[`--extensionDevelopmentPath=${root}`],
      `--extensions-dir=${path.join(temporary, 'extensions')}`,
    ];
    // The agent host of VS Code is not told of the argument above, and starts a login shell unless this
    // says that the environment is that of a terminal already.
    const environment = {
      ...{ ...process.env, VSCODE_CLI: '1' },
      // The programs that a check makes up are scripts for Node, which VS Code is not.
      PLUMBLINE_TEST_NODE: process.execPath,
      ...env,
    };
    const options = {
      env: environment,
      folder: temporary,
      logs,
      crashFolder,
      ...limits,
    };
    const isForced = await runWindow(program, args, options);
    // Added after the wait: two windows run at once, and one would else be lost.
    closedByForce += isForced ? 1 : 0;
  }

  /**
   * Makes a new user data folder for one session, so no run reads what an earlier one left and two
   * runs never wait for one folder's lock. VS Code keeps the rest of what it writes beside it. The names are short for
   * the sockets: the longest path, one of the agent host, has 74 of the 103 bytes that macOS allows.
   */
  const newUserData = () => path.join(temporaryFolder('u-'), 'user-data');

  return {
    ...{ logsPath, newUserData, runSession, temporaryFolder },
    /** Tells how many windows had to be closed so far. */
    closedByForce: () => closedByForce,
  };
}
