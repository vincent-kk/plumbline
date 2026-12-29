import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Runs what a window was started for, and tells the script that started it how that ended, since the window may not
 * close. The console output is often cut, so a failure is also written next to the file with the measurements.
 */
export async function answerScript(act: () => Promise<void>): Promise<void> {
  const answer = (word: 'passed' | 'failed') => {
    const file = process.env.PLUMBLINE_ANSWER_FILE;
    if (file !== undefined) {
      fs.writeFileSync(file, word);
    }
  };
  try {
    await act();
    answer('passed');
  } catch (error) {
    answer('failed');
    const file = process.env.PLUMBLINE_MEASURE_FILE;
    if (file !== undefined) {
      fs.appendFileSync(
        path.join(path.dirname(file), 'failure.log'),
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
    }
    throw error;
  }
}
