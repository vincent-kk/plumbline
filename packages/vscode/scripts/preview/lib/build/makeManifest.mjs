/** The titles and keys of the preview's own commands. */
const OWN = {
  show: { title: 'Show Scene…', key: 'ctrl+alt+s' },
  showAny: { title: 'Show Any Scene of the Checks…', key: 'ctrl+alt+a' },
  next: { title: 'Next Scene', key: 'ctrl+alt+n' },
  previous: { title: 'Previous Scene', key: 'ctrl+alt+p' },
  takeReview: { title: 'Let GitHub Take the Review', key: 'ctrl+alt+g' },
};

/**
 * Makes the manifest of the preview's extension from the product's, so that colors, settings,
 * views and commands are the product's own.
 *
 * @param product - The product's `package.json`.
 * @param ids - The preview's commands by the names of `OWN`.
 * @param gitColors - The colors of git's marks. The product takes them from VS Code's git
 *   extension, which a browser has not.
 * @param scheme - The scheme of the preview's files. The product offers some commands only for
 *   files of the disk, which the preview has none of.
 */
export function makeManifest(product, ids, gitColors, scheme) {
  const contributes = JSON.parse(
    JSON.stringify(product.contributes)
      .replaceAll('resourceScheme == file', `resourceScheme == ${scheme}`)
      .replaceAll(
        'resourceScheme =~ /^(file|',
        `resourceScheme =~ /^(${scheme}|`,
      ),
  );
  const own = Object.entries(OWN);
  return {
    name: 'plumbline-preview',
    displayName: 'Plumbline Preview',
    version: '0.0.0',
    publisher: product.publisher,
    engines: { vscode: product.engines.vscode },
    activationEvents: product.activationEvents,
    browser: './dist/preview.js',
    contributes: {
      ...contributes,
      colors: [...(contributes.colors ?? []), ...gitColors],
      views: {
        ...contributes.views,
        // A resolved view stays with its provider, and each scene has lenses of its own.
        plumbline: contributes.views.plumbline.map((view) => ({
          ...view,
          when: ids.onStage,
        })),
        plumblineReview: contributes.views.plumblineReview.map((view) => ({
          ...view,
          when: ids.onReview,
        })),
      },
      commands: [
        ...contributes.commands,
        ...own.map(([name, { title }]) => ({
          command: ids[name],
          title,
          category: 'Plumbline Preview',
        })),
      ],
      keybindings: [
        ...(contributes.keybindings ?? []),
        ...own.map(([name, { key }]) => ({ command: ids[name], key })),
      ],
    },
  };
}
