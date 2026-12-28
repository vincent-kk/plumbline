/** Gives the variables by which a process, on any system, takes a folder for that of its temporary files. */
export const temporaryEnvironment = (folder: string) => ({
  ...{ TMPDIR: folder, TEMP: folder, TMP: folder },
});
