import * as vscode from 'vscode';

/** Settings of VS Code by their full names; `null` takes one back to its default. */
type Settings = Readonly<Record<string, unknown>>;

/** Where the replaced settings are kept, since a reload of the page can come in the midst of a scene. */
const REPLACED = 'replacedSettings';
/** What scenes that are gone may have left in the browser of somebody who reloaded in one of them. */
const LEFT_BEHIND: Settings = { 'editor.codeLens': null };

const setAll = async (values: Settings) => {
  const settings = vscode.workspace.getConfiguration();
  for (const [name, value] of Object.entries(values)) {
    await settings.update(
      name,
      value ?? undefined,
      vscode.ConfigurationTarget.Global,
    );
  }
};

/**
 * Creates what gives the window the settings of a scene.
 *
 * @param memory - Outlives a reload of the page, as the settings of the browser do.
 * @returns `use`, which first gives back what the scene before replaced, such as a theme chosen
 *   by hand. Calls run one after the other, so that scenes shown in haste leave nothing behind.
 */
export function createSceneSettings(memory: vscode.Memento): {
  use(wanted: Settings | undefined): Promise<void>;
} {
  let last = Promise.resolve();
  const change = async (wanted: Settings) => {
    await setAll(memory.get<Settings>(REPLACED, LEFT_BEHIND));
    const settings = vscode.workspace.getConfiguration();
    const present = Object.keys(wanted).map((name) => [
      name,
      settings.inspect(name)?.globalValue ?? null,
    ]);
    // It is kept first: a reload between the two gives back what was not replaced yet, which is harmless.
    await memory.update(REPLACED, Object.fromEntries(present));
    await setAll(wanted);
  };
  return {
    use: (wanted = {}) => {
      last = last.catch(() => undefined).then(() => change(wanted));
      return last;
    },
  };
}
