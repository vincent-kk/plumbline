import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { refuseSandbox } from './refuseSandbox.mjs';

/** The windows that are open, by what ends each. */
const open = new Set();
const POLL_MS = 100;
/** Between the request to end and the end by force. */
const GRACE_MS = 5_000;

/** Windows has no groups of processes, and a program of its own that ends one with all it started. */
const IS_WINDOWS = process.platform === 'win32';

/** Sends a signal to a program and all it started; none is left when that fails. */
function signalAll({ pid }, signal) {
  try {
    return process.kill(-pid, signal);
  } catch {
    return false;
  }
}

/** Ends a program and all it started, by force when it does not listen. */
async function end(child) {
  if (IS_WINDOWS) {
    const folder = path.join(process.env.SystemRoot, 'System32');
    const args = ['/PID', String(child.pid), '/T', '/F'];
    spawnSync(path.join(folder, 'taskkill.exe'), args);
    return;
  }
  signalAll(child, 'SIGTERM');
  const until = Date.now() + GRACE_MS;
  while (signalAll(child, 0)) {
    if (Date.now() > until) {
      signalAll(child, 'SIGKILL');
      return;
    }
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
}

/** Ends every window that is open, for a script that is stopped. */
export async function endWindows() {
  await Promise.all([...open].map(end));
}

/** The log in which VS Code tells how the extension host ended, in which all of our code runs. */
const MAIN_LOG = 'main.log';
const HOST_ENDED = /Extension host with pid \d+ exited with code: (-?\d+)/g;
/** What tells most of a window that stays; VS Code waits for its agent host, which can hang. */
const TOLD_LOGS = [MAIN_LOG, 'agenthost.log'];
const TOLD_LINES = 6;

/** Reads the exit code of the extension host of a window, or gives nothing while it runs. */
function readHostEnd(logs) {
  const file = path.join(logs, MAIN_LOG);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const code = [...text.matchAll(HOST_ENDED)].at(-1)?.[1];
  return code === undefined ? undefined : Number(code);
}

/** Gives the last lines of what tells why a window stays. */
function lastLines(logs) {
  if (!fs.existsSync(logs)) {
    return [];
  }
  return fs
    .readdirSync(logs, { recursive: true })
    .map(String)
    .filter((name) => TOLD_LOGS.includes(path.basename(name)))
    .flatMap((name) => {
      const text = fs.readFileSync(path.join(logs, name), 'utf8');
      const lines = text.trimEnd().split('\n').slice(-TOLD_LINES);
      return lines.map((line) => `  ${name}: ${line}`);
    });
}

const USER_DATA = '--user-data-dir=';
/** The only name that VS Code gives to its user data in a portable folder. */
const USER_DATA_NAME = 'user-data';
const CRASHES = 'crashes';
const CRASH_RECORD = '.dmp';
/** How a window ends that is closed here. */
const OWN_SIGNALS = ['SIGTERM', 'SIGKILL'];

/**
 * Makes the folder in which a window keeps all that it writes. Without one VS Code writes into files of the user in the
 * home folder too, such as `~/.vscode/argv.json`. With one it does not look at the argument for its user data, so that
 * has to name the same place.
 *
 * @returns {string} The folder that holds the user data.
 */
function makeHome(args) {
  const named = args.filter((one) => one.startsWith(USER_DATA));
  if (named.length !== 1) {
    throw new Error(`A window needs one ${USER_DATA}<folder> of its own.`);
  }
  const userData = named[0].slice(USER_DATA.length);
  if (!path.isAbsolute(userData)) {
    throw new Error(
      `The user data of a window needs a whole path: ${userData}`,
    );
  }
  if (path.basename(userData) !== USER_DATA_NAME) {
    throw new Error(
      `The user data of a window has to be a folder named ${USER_DATA_NAME}, since VS Code would use that and not ${userData}`,
    );
  }
  fs.mkdirSync(userData, { recursive: true });
  return path.dirname(userData);
}

/**
 * Tells of each program of the window that crashed, the ones that VS Code goes on without too.
 *
 * @param {string} folder - Where VS Code wrote the records, which goes with the window.
 * @param {string} kept - Where they are put, to be looked at later.
 */
function keepCrashes(folder, kept) {
  if (!fs.existsSync(folder)) {
    return;
  }
  const records = fs
    .readdirSync(folder, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(CRASH_RECORD));
  for (const name of records) {
    const file = path.join(kept, path.basename(name));
    fs.mkdirSync(kept, { recursive: true });
    fs.copyFileSync(path.join(folder, name), file);
    console.error(`VS Code recorded a crash: ${file}`);
  }
}

/**
 * Starts a window that runs checks, and waits until it has closed. The checks write `passed` or
 * `failed` into the file that `PLUMBLINE_ANSWER_FILE` names. A window can stay open after that, since
 * VS Code waits for programs of its own. Our code runs in the extension host only: when that has ended
 * well, the window is closed and that is told. When it has not, we may be what holds it, and it fails.
 *
 * It writes into the folder that holds its user data. Outside of it macOS notes one time for each window, in the
 * preferences of VS Code (`SKPurchaseIntentUpdatesLastChecked`), which does no harm. VS Code records its crashes by
 * itself and is asked to leave out the handler of the system. That this keeps macOS from showing a crash to the user
 * is a guess that nothing has shown.
 *
 * @param {string} program - VS Code.
 * @param {readonly string[]} args - Its arguments, with one `--user-data-dir` whose last folder is `user-data`. Two
 *   windows need two different folders around it.
 * @param {object} options - `env` for its environment, `folder` for the file with the answer,
 *   `logs` for the folder of its logs, which no other window writes into, `crashFolder` for the records of its crashes,
 *   which stay there, `hostMs` for how long it
 *   may stay after its extension host has ended, `closeMs` for how long it may stay after the
 *   answer otherwise, and `limitMs` for how long the answer may take.
 * @returns {Promise<boolean>} Whether it was closed by force.
 * @throws {Error} When the checks failed or gave no answer, or the window crashed or ended with a failure. In a sandbox
 *   nothing is started.
 */
export async function runWindow(
  program,
  args,
  {
    env,
    folder,
    logs,
    crashFolder,
    hostMs = 5_000,
    closeMs = 30_000,
    limitMs = 600_000,
  },
) {
  refuseSandbox(env);
  const home = makeHome(args);
  const crashes = path.join(home, CRASHES);
  const answerFile = path.join(fs.mkdtempSync(path.join(folder, 'a-')), 'a');
  const given = [...args, `--crash-reporter-directory=${crashes}`];
  const child = spawn(program, given, {
    env: {
      ...env,
      PLUMBLINE_ANSWER_FILE: answerFile,
      VSCODE_PORTABLE: home,
    },
    stdio: ['ignore', 'inherit', 'inherit'],
    // The leader of a group, so that all it starts can be ended with it.
    detached: !IS_WINDOWS,
  });
  const answer = () =>
    fs.existsSync(answerFile) ? fs.readFileSync(answerFile, 'utf8') : '';
  let closed;
  const closing = new Promise((done, fail) => {
    child.once('error', fail);
    child.once('exit', (code, signal) => done((closed = { code, signal })));
  });
  open.add(child);
  let isStuck = false;
  try {
    let until = Date.now() + limitMs;
    let isAnswered = false;
    let isHostOver = false;
    while (closed === undefined) {
      await Promise.race([
        closing,
        new Promise((done) => setTimeout(done, POLL_MS)),
      ]);
      if (!isAnswered && answer() !== '') {
        isAnswered = true;
        until = Date.now() + closeMs;
      }
      if (isAnswered && !isHostOver && readHostEnd(logs) !== undefined) {
        isHostOver = true;
        until = Date.now() + hostMs;
      }
      if (closed === undefined && Date.now() > until) {
        isStuck = true;
        const since = isHostOver
          ? `${hostMs / 1000} s after its extension host ended`
          : `${closeMs / 1000} s later`;
        console.error(
          isAnswered
            ? `The checks ${answer()}, and their window was still open ${since}. It is closed now.`
            : `The checks gave no answer within ${limitMs / 1000} s. Their window is closed now.`,
        );
        lastLines(logs).forEach((line) => console.error(line));
        await end(child);
        await closing;
      }
    }
  } finally {
    open.delete(child);
  }
  keepCrashes(crashes, crashFolder);
  const told = answer();
  const ended = closed.code ?? closed.signal;
  const hostEnd = readHostEnd(logs);
  console.log(
    `Window ended: ${ended}, checks: ${told || 'no answer'}, extension host: ${hostEnd ?? 'no end'}`,
  );
  if (closed.signal !== null && !OWN_SIGNALS.includes(closed.signal)) {
    throw new Error(`VS Code itself crashed with ${closed.signal}.`);
  }
  if (told !== 'passed') {
    throw new Error(
      told === 'failed'
        ? 'The checks in the window failed.'
        : `The window ended with ${ended} before its checks gave an answer.`,
    );
  }
  if (isStuck && hostEnd !== 0) {
    throw new Error(
      'The checks passed, but the window stayed open, and its extension host had not ended well.',
    );
  }
  if (!isStuck && closed.code !== 0) {
    throw new Error(`The checks passed, but the window ended with ${ended}.`);
  }
  return isStuck;
}
