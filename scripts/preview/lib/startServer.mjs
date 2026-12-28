import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { choosePort } from './choosePort.mjs';
import { HOST, ROOT, VSCODE_COMMIT, WEB_FOLDER } from './paths.mjs';

const START_MS = 20_000;

const answers = (address) =>
  fetch(address).then(
    () => true,
    () => false,
  );

/**
 * Starts VS Code for the Web with the preview's extension and folder. Call it only while the web
 * build is there: `test-web` would download it otherwise.
 *
 * @param places - What `buildPreview` filled.
 * @param wantedPort - The port to use when it is free; any port when omitted.
 * @returns The address of the page and its port, what stops the server, and the end of it.
 */
export async function startServer({ extension, workspace }, wantedPort) {
  const port = await choosePort(wantedPort);
  const child = spawn(
    process.execPath,
    [
      path.join(ROOT, 'node_modules/@vscode/test-web/out/server/index.js'),
      '--browser=none',
      `--host=${HOST}`,
      `--port=${port}`,
      '--quality=stable',
      `--commit=${VSCODE_COMMIT}`,
      `--testRunnerDataDir=${WEB_FOLDER}`,
      `--extensionDevelopmentPath=${extension}`,
      workspace,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let said = '';
  const ended = new Promise((done) => child.once('exit', done));
  await new Promise((resolve, reject) => {
    const fail = () => {
      child.kill();
      reject(new Error(`the server did not start:\n${said}`));
    };
    const timer = setTimeout(fail, START_MS);
    const hear = (chunk) => {
      said += String(chunk);
      if (said.includes('Listening on')) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', hear);
    child.stderr.on('data', hear);
    void ended.then(() => {
      clearTimeout(timer);
      fail();
    });
  });
  // The pages of webviews are at `*.localhost`, which must be of the same site.
  const address = `http://localhost:${port}`;
  // The server says that it listens a moment before it answers.
  const end = Date.now() + START_MS;
  while (!(await answers(address)) && Date.now() < end) {
    await new Promise((done) => setTimeout(done, 100));
  }
  return {
    address,
    port,
    ended,
    stop: async () => {
      child.kill();
      await ended;
    },
  };
}
