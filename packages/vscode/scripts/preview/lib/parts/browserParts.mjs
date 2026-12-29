import * as fs from 'node:fs';
import * as path from 'node:path';

/** What a headless run of Chromium needs; the window of the full one is never opened. */
const NEEDED = {
  'chromium-headless-shell': 'Chromium without a window (about 220 MB)',
  ffmpeg: 'ffmpeg, which Playwright installs with it (a few MB)',
};

/** The browsers a package of playwright-core uses, as `<name>@<revision>`; none if it is gone. */
const browsersOf = (manifest) =>
  fs.existsSync(manifest)
    ? JSON.parse(fs.readFileSync(manifest, 'utf8')).browsers
    : [];

/**
 * The headless Chromium of the installed Playwright, in the folder all projects of the user
 * share. Playwright notes each project that installed something there in `.links`; its own
 * `uninstall` would also delete what projects that are gone left, so it is not used.
 *
 * @param options.cache - The shared folder.
 * @param options.own - The folder of this project's playwright-core.
 * @param options.install - Installs all of them; Playwright skips what is there.
 */
export function browserParts({ cache, own, install }) {
  const links = path.join(cache, '.links');
  const linked = fs.existsSync(links)
    ? fs.readdirSync(links).map((name) => {
        const link = path.join(links, name);
        return { link, project: fs.readFileSync(link, 'utf8').trim() };
      })
    : [];
  return browsersOf(path.join(own, 'browsers.json'))
    .filter(({ name }) => name in NEEDED)
    .map(({ name, revision }) => {
      const place = path.join(
        cache,
        `${name.replaceAll('-', '_')}-${revision}`,
      );
      /** Deletes an unfinished copy; the link stays, since other parts may be complete. */
      const discard = () => fs.rmSync(place, { recursive: true, force: true });
      return {
        title: NEEDED[name],
        place,
        isThere: () => fs.existsSync(path.join(place, 'INSTALLATION_COMPLETE')),
        install,
        keptFor: () =>
          linked
            .map(({ project }) => project)
            .filter((project) => project !== own)
            .filter((project) =>
              browsersOf(path.join(project, 'browsers.json')).some(
                (used) => used.name === name && used.revision === revision,
              ),
            ),
        discard,
        remove: () => {
          discard();
          linked
            .filter(({ project }) => project === own)
            .forEach(({ link }) => fs.rmSync(link, { force: true }));
        },
      };
    });
}
