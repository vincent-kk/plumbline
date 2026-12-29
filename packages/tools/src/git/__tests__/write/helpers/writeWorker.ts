// Runs one write in a process of its own, which a test kills: the arguments are the folder of the repository
// and the call as JSON.
import { testWriter } from '#tools/__tests__/helpers/testWriter';

const [, , root = '', call = ''] = process.argv;
const target = { root, commonDir: `${root}/.git` };
void testWriter().writer.hold(target, (write) => write(JSON.parse(call)));
