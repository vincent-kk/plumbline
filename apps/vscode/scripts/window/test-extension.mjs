// Runs the extension in a real VS Code window. Bundles the in-host suite with esbuild,
// then @vscode/test-electron downloads VS Code (the lowest tested engine version) into
// .vscode-test/, which loads the suite through --extensionTestsPath. A window that
// stays open after its extension host has ended is closed, and the last line tells how many were.
// Expects dist/extension.js to be built first (the test:extension script does that).
// It runs the full suite, then a session that opens a file with the window, then two
// windows at once: --only-windows runs these alone. Then come a session with pull requests, which --only-pulls runs alone, and
// one behind a proxy, which --only-proxy runs alone. Two of these options together run both parts. On macOS
// the windows stay off the screen unless --show-window is given.
// --only-graph runs the check of the branch graph alone.
// --graph-source <repository> only measures the graph of a repository, which is only read: from the press that opens the
// tab to its page, its rows, their titles, the numbers of pull requests and the row of what is not committed.
// Usage: pnpm run test:extension [--show-window] [--only-windows] [--only-pulls] [--only-proxy] | --only-graph | --graph-source <repository>
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { filesWithSecret } from './filesWithSecret.mjs';
import { freePort } from './freePort.mjs';
import { refuseSandbox } from './refuseSandbox.mjs';
import { textFileIn } from './textFileIn.mjs';
import { openSessions } from './windowSessions.mjs';

// Throws on an option it does not know, before anything is built or started.
const {
  'show-window': showWindow,
  'only-windows': onlyWindows,
  'only-proxy': onlyProxy,
  'only-pulls': onlyPulls,
  'only-graph': onlyGraph,
  'graph-source': graphSource,
} = parseArgs({
  options: {
    'show-window': { type: 'boolean', default: false },
    'only-windows': { type: 'boolean', default: false },
    'only-proxy': { type: 'boolean', default: false },
    'only-pulls': { type: 'boolean', default: false },
    'only-graph': { type: 'boolean', default: false },
    'graph-source': { type: 'string' },
  },
}).values;

// Before anything is built or downloaded.
refuseSandbox(process.env);

const EXTENSION_ID = 'vincent-kkelvin.plumbline';
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const suite = path.join(
  root,
  'out',
  'extension-tests',
  'extensionLifecycle.js',
);

await esbuild.build({
  entryPoints: [
    path.join(root, 'src', '__tests__', 'extension', 'extensionLifecycle.ts'),
  ],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  outfile: suite,
  external: ['vscode'],
  logLevel: 'warning',
});

/** The page of the graph in these windows, under the name that the shell of the graph loads. */
const graphFolder = path.join(root, 'out', 'extension-tests', 'graph-check');
await esbuild.build({
  entryPoints: [
    path.join(root, 'src', '__tests__', 'extension', 'graphCheck', 'page.ts'),
  ],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  outfile: path.join(graphFolder, 'graph.js'),
  logLevel: 'warning',
});

const { closedByForce, logsPath, newUserData, runSession, temporaryFolder } =
  await openSessions({
    ...{ root, suite, isShown: showWindow },
    crashFolder: path.join(root, 'out', 'extension-tests', 'crashes'),
  });
const preopened = preopenedRepository();
// Every session keeps its cache here, never in the user's cache folder.
const cacheDir = temporaryFolder('plumbline-test-cache-');
// The window checks append their PLUMBLINE_MEASURE lines here as well as to stdout.
const measureFile = path.join(root, 'out', 'extension-tests', 'measure.log');
fs.mkdirSync(path.dirname(measureFile), { recursive: true });
fs.rmSync(measureFile, { force: true });
fs.rmSync(path.join(path.dirname(measureFile), 'failure.log'), { force: true });
process.env.PLUMBLINE_MEASURE_FILE = measureFile;
try {
  const launchArgs = ['--disable-extensions', '--profile-temp'];
  if (onlyGraph || graphSource !== undefined) {
    const userData = `--user-data-dir=${newUserData()}`;
    await runSession('graph', [...launchArgs, userData], {
      PLUMBLINE_ONLY_GRAPH: '1',
      PLUMBLINE_TEST_GRAPH_FOLDER: graphFolder,
      ...(graphSource !== undefined && {
        PLUMBLINE_GRAPH_FILE: textFileIn(path.resolve(graphSource)),
      }),
      PLUMBLINE_TEST_CACHE_DIR: cacheDir,
    });
  } else {
    const isWhole = !onlyWindows && !onlyPulls && !onlyProxy;
    if (isWhole || onlyWindows) {
      await runWindowSessions(launchArgs);
    }
    if (isWhole || onlyPulls) {
      await runPullSession(launchArgs);
    }
    if (isWhole || onlyProxy) {
      await runProxySession(launchArgs);
    }
  }
  const problems = extensionLogProblems(logsPath);
  if (problems.length > 0) {
    console.error(
      `Extension host logged problems for ${EXTENSION_ID}:\n${problems.join('\n')}`,
    );
    process.exitCode = 1;
  } else {
    // Any other window that stays open is a failure.
    const reason = closedByForce() > 0 ? ' extensionHostEnded=yes' : '';
    console.log(
      `EXTENSION_LIFECYCLE_OK closedByForce=${closedByForce()}${reason}`,
    );
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}

/**
 * Builds the repository of the pre-opened session with one committed file. The test
 * scaffolding starts git directly, with no global or system configuration.
 *
 * @returns The temporary folder and the file to open.
 */
function preopenedRepository() {
  const folder = temporaryFolder('plumbline-preopened-');
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Synthetic Author',
    GIT_AUTHOR_EMAIL: 'author@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic Committer',
    GIT_COMMITTER_EMAIL: 'committer@example.invalid',
  };
  const git = (args) => {
    const result = spawnSync('git', args, { cwd: folder, env });
    if (result.status !== 0) {
      throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
    }
  };
  git(['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(folder, 'f.txt'), 'one\ntwo\n');
  fs.writeFileSync(path.join(folder, 'g.txt'), 'three\n');
  git(['add', 'f.txt', 'g.txt']);
  git(['commit', '-q', '-m', 'Seed the file']);
  return {
    folder,
    file: path.join(folder, 'f.txt'),
    other: path.join(folder, 'g.txt'),
  };
}

/**
 * Builds the repositories of the two-window session: a source with three files and two
 * independent clones of it, a marker folder and a cache folder. The test scaffolding
 * starts git directly, with no global or system configuration.
 */
function sharedRepositories() {
  const folder = temporaryFolder('plumbline-shared-');
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Synthetic Author',
    GIT_AUTHOR_EMAIL: 'author@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic Committer',
    GIT_COMMITTER_EMAIL: 'committer@example.invalid',
  };
  const git = (cwd, args) => {
    const result = spawnSync('git', args, { cwd, env });
    if (result.status !== 0) {
      throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
    }
  };
  const source = path.join(folder, 'source');
  fs.mkdirSync(source);
  git(source, ['init', '-q', '-b', 'main']);
  for (const name of ['f1.txt', 'f2.txt', 'warm.txt']) {
    fs.writeFileSync(path.join(source, name), `${name}\n`);
  }
  git(source, ['add', '.']);
  git(source, ['commit', '-q', '-m', 'Seed the shared files']);
  const clones = {
    first: path.join(folder, 'a'),
    second: path.join(folder, 'b'),
  };
  for (const clone of Object.values(clones)) {
    git(folder, ['clone', '-q', '--no-local', source, clone]);
  }
  const markers = path.join(folder, 'markers');
  const cache = path.join(folder, 'cache');
  fs.mkdirSync(markers);
  return { folder, clones, markers, cache, windows: temporaryFolder('u-') };
}

/**
 * Scans every log file VS Code wrote for error lines that name this extension, which is
 * where an exception thrown by activate or deactivate ends up.
 *
 * @param directory - The folder passed to VS Code as --logsPath.
 * @returns The offending lines; empty when there are none.
 */
function extensionLogProblems(directory) {
  const lines = [];
  for (const entry of fs.readdirSync(directory, { recursive: true })) {
    const file = path.join(directory, String(entry));
    if (!file.endsWith('.log') || !fs.statSync(file).isFile()) {
      continue;
    }
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (line.includes('[error]') && line.includes(EXTENSION_ID)) {
        lines.push(line);
      }
    }
  }
  return lines;
}

/**
 * Runs the full suite, the session that opens a file with the window, and the two windows
 * that share a cache.
 *
 * @param launchArgs - The arguments every session starts VS Code with.
 */
async function runWindowSessions(launchArgs) {
  await runSession(
    'suite',
    [...launchArgs, `--user-data-dir=${newUserData()}`],
    {
      PLUMBLINE_TEST_GRAPH_FOLDER: graphFolder,
      PLUMBLINE_TEST_CACHE_DIR: cacheDir,
      PLUMBLINE_RESTART_FILES: [preopened.file, preopened.other].join('\n'),
    },
  );
  // A second, short session opens a file with the window, before the extension wakes.
  await runSession(
    'preopened',
    [...launchArgs, `--user-data-dir=${newUserData()}`, preopened.file],
    {
      PLUMBLINE_PREOPENED_FILE: preopened.file,
      PLUMBLINE_TEST_CACHE_DIR: cacheDir,
    },
  );
  // Two windows at once over one cache folder, each with its own user data and clone.
  const shared = sharedRepositories();
  await Promise.all(
    ['first', 'second'].map((role) =>
      runSession(
        role,
        [
          '--disable-extensions',
          `--user-data-dir=${path.join(shared.windows, role, 'user-data')}`,
        ],
        {
          PLUMBLINE_SHARED_ROLE: role,
          PLUMBLINE_SHARED_MARKERS: shared.markers,
          PLUMBLINE_SHARED_CLONE: shared.clones[role],
          PLUMBLINE_TEST_CACHE_DIR: shared.cache,
        },
      ),
    ),
  );
}

/**
 * Makes two self-signed certificates with `openssl`: `trusted` for `trusted.example`,
 * `other.example` and `127.0.0.1`, which the proxy session is started to trust, and `unknown`.
 *
 * @returns The temporary folder with a `.key` and a `.cert` file for each.
 */
function createCertificates() {
  const folder = temporaryFolder('plumbline-tls-');
  const names = {
    trusted: ['DNS:trusted.example', 'DNS:other.example', 'IP:127.0.0.1'],
    unknown: ['DNS:unknown.example'],
  };
  for (const [name, hosts] of Object.entries(names)) {
    const result = spawnSync('openssl', [
      ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'],
      ...['-subj', `/CN=${name}.example`],
      '-addext',
      `subjectAltName=${hosts.join(',')}`,
      ...['-keyout', path.join(folder, `${name}.key`)],
      ...['-out', path.join(folder, `${name}.cert`)],
    ]);
    if (result.status !== 0) {
      throw new Error(`openssl: ${result.stderr}`);
    }
  }
  return folder;
}

/**
 * Runs the session behind a proxy. It starts with a proxy setting and trusts a certificate of
 * its own.
 *
 * @param launchArgs - The arguments every session starts VS Code with.
 */
async function runProxySession(launchArgs) {
  const certificates = createCertificates();
  const proxyPort = await freePort();
  const proxyUserData = newUserData();
  fs.mkdirSync(path.join(proxyUserData, 'User'), { recursive: true });
  fs.writeFileSync(
    path.join(proxyUserData, 'User', 'settings.json'),
    JSON.stringify({ 'http.proxy': `http://127.0.0.1:${proxyPort}` }),
  );
  await runSession(
    'proxy',
    [...launchArgs, `--user-data-dir=${proxyUserData}`],
    {
      PLUMBLINE_CERTIFICATES: certificates,
      PLUMBLINE_PROXY_PORT: String(proxyPort),
      NODE_EXTRA_CA_CERTS: path.join(certificates, 'trusted.cert'),
      PLUMBLINE_TEST_CACHE_DIR: cacheDir,
    },
  );
}

/**
 * Runs the session with pull requests, with a fake `gh` and a fake GitHub, then looks for the
 * token of the fake `gh` in every byte the session wrote.
 *
 * @param launchArgs - The arguments every session starts VS Code with.
 */
async function runPullSession(launchArgs) {
  const ghFolder = temporaryFolder('plumbline-gh-path-');
  const cache = temporaryFolder('plumbline-pulls-');
  const logs = path.join(logsPath, 'pulls');
  const userData = newUserData();
  const token = `seeded-${randomBytes(16).toString('hex')}`;
  // Chromium opens it to this machine alone, and refuses what a page of a browser asks there.
  const pagePort = await freePort();
  // The filters of this folder meet the user's and the default ones.
  const workspace = temporaryFolder('plumbline-folder-');
  fs.mkdirSync(path.join(workspace, '.vscode'));
  fs.writeFileSync(
    path.join(workspace, '.vscode', 'settings.json'),
    JSON.stringify({
      'plumbline.pullRequest.filters': { Theirs: { exclude: ['x'] } },
    }),
  );
  await runSession(
    'pulls',
    [
      ...launchArgs,
      `--user-data-dir=${userData}`,
      '--disable-workspace-trust',
      `--remote-debugging-port=${pagePort}`,
      workspace,
    ],
    {
      PLUMBLINE_SEEDED_TOKEN: token,
      PLUMBLINE_TEST_GH_FOLDER: ghFolder,
      PLUMBLINE_TEST_PAGE_PORT: String(pagePort),
      PLUMBLINE_TEST_API: `http://127.0.0.1:${await freePort()}`,
      PLUMBLINE_TEST_CACHE_DIR: cache,
    },
  );
  // Without these three the search below would prove nothing.
  if (filesWith(logs, ' github ').length === 0) {
    throw new Error('no log line of a request was written');
  }
  if (filesWith(cache, '').length === 0) {
    throw new Error('nothing was stored');
  }
  if (filesWith(userData, '').length === 0) {
    throw new Error('the window had its user data elsewhere');
  }
  const found = [logs, cache, path.dirname(userData)].flatMap((folder) =>
    filesWithSecret(folder, token),
  );
  if (found.length > 0) {
    throw new Error(`the token was written to ${found.join(', ')}`);
  }
  console.log('PULLS_TOKEN_NOT_WRITTEN');
}

/** Lists the files under a folder whose bytes contain `text`. */
function filesWith(folder, text) {
  return fs
    .readdirSync(folder, { recursive: true })
    .map((entry) => path.join(folder, String(entry)))
    .filter((file) => fs.lstatSync(file).isFile())
    .filter((file) => fs.readFileSync(file).includes(text));
}
