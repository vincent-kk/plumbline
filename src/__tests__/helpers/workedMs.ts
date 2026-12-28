/** The time the processor worked for this process, which others on the computer do not lengthen. */
export const workedMs = () => {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
};
