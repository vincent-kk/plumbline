// Sends a made-up token to a server of its own, for runMeasure.test.ts.
import * as http from 'node:http';

const server = http.createServer((_, response) => response.end('ok'));
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address() as { port: number };
  const headers = { authorization: `Bearer ${process.argv[2]}` };
  http.get({ host: '127.0.0.1', port, headers, agent: false }, (response) => {
    response.resume().on('end', () => {
      console.log(`status ${response.statusCode}`);
      console.log(`options ${process.env.NODE_OPTIONS ?? 'none'}`);
      console.log(`native ${process.env.NODE_DEBUG_NATIVE ?? 'none'}`);
      console.log(`kept ${process.env.PLUMBLINE_KEPT}`);
      server.close();
      process.exitCode = 3;
    });
  });
});
