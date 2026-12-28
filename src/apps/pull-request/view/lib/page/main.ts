// The script of the page: the build bundles it into one file, which the shell of the webview loads.
import { startReviewPage } from './startReviewPage';

startReviewPage(() => Date.now() / 1000);
