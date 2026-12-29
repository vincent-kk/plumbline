// `pnpm run vscode preview:setup`: downloads what the preview needs and is not there yet, then ends. It
// starts no server and opens nothing. It may be stopped and run again at any time.
import { headlessBrowser, webBuild } from './lib/parts/previewParts.mjs';
import { setUpParts } from './lib/parts/setUpParts.mjs';

const parts = [webBuild(), ...headlessBrowser()];
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGHUP', 129],
  ['SIGTERM', 143],
]) {
  process.on(signal, () => {
    parts
      .filter(({ isThere }) => !isThere())
      .forEach(({ discard }) => discard());
    process.exit(code);
  });
}

const isDone = await setUpParts(parts, console.log);
console.log(isDone ? 'PREVIEW_SETUP_OK' : 'PREVIEW_SETUP_FAILED');
process.exitCode = isDone ? 0 : 1;
