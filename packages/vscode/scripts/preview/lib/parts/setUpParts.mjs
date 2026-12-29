/**
 * Downloads the parts that are missing, one after another. What it downloads and where to is
 * said first.
 *
 * @param say - Tells the user one thing.
 * @returns Whether every part is there in the end.
 */
export async function setUpParts(parts, say) {
  for (const { title, place, isThere, install } of parts) {
    if (isThere()) {
      say(`${title} is there already: ${place}`);
      continue;
    }
    say(`Downloading ${title} to ${place}`);
    try {
      await install();
      if (!isThere()) {
        throw new Error('the download ended without a complete copy');
      }
    } catch (error) {
      say(
        `${title} could not be downloaded: ${error.message}\nCheck the network and the reason above, then run \`pnpm run vscode preview:setup\` again; it goes on where it stopped.`,
      );
      return false;
    }
  }
  return true;
}
