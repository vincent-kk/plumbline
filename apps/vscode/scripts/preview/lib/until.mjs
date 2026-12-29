export const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** Asks again until the answer is good or the time is over; gives the last answer. */
export async function until(ask, isGood, ms) {
  const end = Date.now() + ms;
  let answer = await ask();
  while (!isGood(answer) && Date.now() < end) {
    await pause(50);
    answer = await ask();
  }
  return answer;
}
