/** The addresses each page of the preview opened in the browser since they were forgotten last. */
const opened = new WeakMap();

/** Starts to listen for the addresses a page opens. They are asked for and never reached. */
export function hearOpened(page) {
  opened.set(page, []);
  page.context().on('request', (request) => {
    if (request.isNavigationRequest() && !request.url().includes('localhost')) {
      opened.get(page).push(request.url());
    }
  });
}

/** Gives the addresses, one in a line. */
export const readOpened = (page) => (opened.get(page) ?? []).join('\n');

/** Forgets them, before the next scene. */
export const forgetOpened = (page) => void opened.set(page, []);
