/**
 * Stops a script that would start VS Code in the sandbox of a coding agent. VS Code dies there while it starts, and
 * macOS shows each of these deaths to the user of the machine.
 *
 * @param {Readonly<Record<string, string | undefined>>} env - The environment of the script.
 * @throws {Error} In such a sandbox, which `SANDBOX_RUNTIME` tells.
 */
export function refuseSandbox(env) {
  if (env.SANDBOX_RUNTIME === '1') {
    throw new Error(
      'VS Code cannot start in this sandbox (SANDBOX_RUNTIME=1): it would crash, and the system would show that to the user. Run this outside of it.',
    );
  }
}
