import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * The build of VS Code for the Web, in a folder of its own: `test-web` deletes the whole folder
 * before a download, so nothing else may be in it.
 *
 * @param folder - The folder `test-web` gets as `--testRunnerDataDir`.
 * @param commit - The commit of the build.
 * @param download - Downloads the build into `folder`; rejects when it fails.
 */
export function webBuildPart(folder, commit, download) {
  const name = `vscode-web-stable-${commit}`;
  const place = path.join(folder, name);
  const remove = () => {
    fs.rmSync(place, { recursive: true, force: true });
    if (fs.existsSync(folder) && fs.readdirSync(folder).length === 0) {
      fs.rmdirSync(folder);
    }
  };
  return {
    title: 'VS Code for the Web (about 205 MB)',
    place,
    // `test-web` writes this file last and looks for it as well.
    isThere: () => fs.existsSync(path.join(place, 'version')),
    remove,
    discard: remove,
    keptFor: () => [],
    install: async () => {
      const others = fs.existsSync(folder)
        ? fs.readdirSync(folder).filter((entry) => entry !== name)
        : [];
      if (others.length > 0) {
        throw new Error(
          `${folder} must hold nothing else, but has: ${others.join(', ')}`,
        );
      }
      try {
        await download();
      } catch (error) {
        remove();
        throw error;
      }
    },
  };
}
