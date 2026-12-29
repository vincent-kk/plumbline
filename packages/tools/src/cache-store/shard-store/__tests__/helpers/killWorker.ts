// Entry of one kill-test worker: the kill test bundles this file and forks Node on it with
// the worker's JSON configuration as the only argument; the coordinator kills it at random.
import { startKillWorker } from './startKillWorker';

startKillWorker(JSON.parse(process.argv[2] ?? '{}'));
