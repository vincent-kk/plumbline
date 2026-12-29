// VS Code loads the bundle esbuild.mjs builds from this file (package.json "main") and calls the
// two exports by their names.
export { activate } from './lib/lifecycle/activate';
export { deactivate } from './lib/lifecycle/deactivate';
