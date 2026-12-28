/** Tells whether a process runs. One that has ended counts until whoever started it knows of its end. */
export const isAlive = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
