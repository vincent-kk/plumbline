import * as path from 'node:path';

/** Names a file in a folder by which the locator finds the repository of the folder. None has to be there. */
export const probeIn = (folder: string): string => path.join(folder, 'any');
