import net from 'node:net';

const host = '127.0.0.1';
const ports = [4000, 5173];

function probe(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    server.unref();
    server.once('error', (error) => {
      finish({ port, available: false, code: error?.code ?? 'UNKNOWN' });
    });

    server.listen({ host, port, exclusive: true }, () => {
      server.close(() => finish({ port, available: true }));
    });
  });
}

const results = await Promise.all(ports.map(probe));
const busy = results.filter((result) => !result.available);

if (busy.length > 0) {
  for (const result of busy) {
    const reason = result.code === 'EADDRINUSE'
      ? 'already in use'
      : result.code === 'EACCES'
        ? 'not available to this process'
        : `unavailable (${result.code})`;
    console.error(`[ERROR] TCP port ${result.port} is ${reason}.`);
  }
  process.exit(1);
}

console.log('[CHECK] Local ports 4000 and 5173 are available.');
