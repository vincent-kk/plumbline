import { LIST_LIMIT_MS } from '#core/tools/platform/constants/treeEnd';
import type { ProcessTools } from '#core/tools/platform/types/processTree';
import { readProcessList } from './readProcessList';
import { runSystemProgram } from './runSystemProgram';

const POWERSHELL = ['WindowsPowerShell', 'v1.0', 'powershell.exe'];
const TASKKILL = ['taskkill.exe'];
/**
 * One line for each process. It has no quotes that the command line would have to carry. The times are universal: by those of the place
 * a process could begin before its parent in the hour when summer time ends.
 */
const LIST = [
  'Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,Name',
  "ForEach-Object { '{0} {1} {2} {3}' -f $_.ProcessId,$_.ParentProcessId,$(if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().Ticks }),$_.Name }",
].join(' | ');

/** What Windows itself has for it. PowerShell can be forbidden on a managed machine; then there is no list. */
export const processTools: ProcessTools = {
  list: async () => {
    const args = ['-NoProfile', '-NonInteractive', '-Command', LIST];
    const text = await runSystemProgram(POWERSHELL, args, LIST_LIMIT_MS);
    const all = readProcessList(text ?? '');
    return all.length > 0 ? all : undefined;
  },
  end: async (pids, isTree) => {
    const named = pids.flatMap((pid) => ['/PID', String(pid)]);
    const args = ['/F', ...(isTree ? ['/T'] : []), ...named];
    return (
      (await runSystemProgram(TASKKILL, args, LIST_LIMIT_MS)) !== undefined
    );
  },
};
