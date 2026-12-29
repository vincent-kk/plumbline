// `pnpm run vscode preview`: shows the lenses in VS Code for the Web at an address of this machine, and
// builds them again on every change; an open page tells of a new build. It opens no browser and
// downloads nothing. Ctrl-C ends it.
import { buildPreview } from './lib/build/buildPreview.mjs';
import { webBuild } from './lib/parts/previewParts.mjs';
import { PREVIEW_PORT, SERVED } from './lib/paths.mjs';
import { startServer } from './lib/startServer.mjs';

if (!webBuild().isThere()) {
  console.error(
    'VS Code for the Web is not there yet. Run `pnpm run vscode preview:setup` once, then this again.',
  );
  process.exit(1);
}
const stopWatching = await buildPreview(SERVED, {
  onRebuild: (problems) =>
    console.log(
      problems.length === 0
        ? 'Built again.'
        : `Not built:\n${problems.join('\n')}`,
    ),
});
const server = await startServer(SERVED, PREVIEW_PORT);
let isStopping = false;
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGHUP', 129],
  ['SIGTERM', 143],
]) {
  process.on(signal, async () => {
    isStopping = true;
    process.exitCode = code;
    await Promise.all([server.stop(), stopWatching()]);
  });
}
if (server.port !== PREVIEW_PORT) {
  console.warn(
    `Port ${PREVIEW_PORT} is taken, perhaps by another preview, so the address is another one than usual.`,
  );
}
console.log(`The preview is at ${server.address}`);
console.log(
  'In the page: Ctrl+Alt+S chooses what to look at, Ctrl+Alt+N and Ctrl+Alt+P go to the next and the previous one, Ctrl+Alt+A chooses any scene of the checks. "Preferences: Color Theme" changes the theme. Ctrl+C here ends the preview.',
);
await server.ended;
if (!isStopping) {
  await stopWatching();
  console.error(
    'The server ended by itself. Run `pnpm run vscode preview` again.',
  );
  process.exitCode = 1;
}
