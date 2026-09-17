import net from 'node:net';
import { execFileSync } from 'node:child_process';

const HOST = '127.0.0.1';
const targets = [
  {
    port: 4000,
    label: 'Meterix API',
    async isMeterix() {
      try {
        const response = await fetch(`http://${HOST}:4000/api/health`, {
          signal: AbortSignal.timeout(1500),
          headers: { accept: 'application/json' },
        });
        if (!response.ok) return false;
        const body = await response.json();
        return body?.service === 'phoenix-api' && body?.problemStatement === 'SIH26036';
      } catch {
        return false;
      }
    },
  },
  {
    port: 5173,
    label: 'Meterix web',
    async isMeterix() {
      try {
        const response = await fetch(`http://${HOST}:5173/`, {
          signal: AbortSignal.timeout(1500),
          headers: { accept: 'text/html' },
        });
        if (!response.ok) return false;
        const body = await response.text();
        return /<title>\s*Meterix\s*[—-]\s*Legal Metrology\s*<\/title>/i.test(body)
          || body.includes('Meterix Legal Metrology verification lifecycle');
      } catch {
        return false;
      }
    },
  },
];

function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    server.unref();
    server.once('error', () => finish(false));
    server.listen({ host: HOST, port, exclusive: true }, () => {
      server.close(() => finish(true));
    });
  });
}

function windowsPidsForPort(port) {
  const output = execFileSync('netstat', ['-ano', '-p', 'tcp'], {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  });

  const pids = new Set();
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^\s*TCP\s+(\S+)\s+(\S+)\s+LISTENING\s+(\d+)\s*$/i);
    if (!match) continue;
    const localAddress = match[1];
    const pid = Number(match[3]);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    if (localAddress.endsWith(`:${port}`)) pids.add(pid);
  }
  return [...pids];
}

function unixPidsForPort(port) {
  try {
    const output = execFileSync('fuser', ['-n', 'tcp', String(port)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return [...new Set((output.match(/\d+/g) ?? []).map(Number).filter((pid) => pid > 0))];
  } catch (error) {
    const output = String(error?.stdout ?? '');
    return [...new Set((output.match(/\d+/g) ?? []).map(Number).filter((pid) => pid > 0))];
  }
}

function pidsForPort(port) {
  try {
    return process.platform === 'win32' ? windowsPidsForPort(port) : unixPidsForPort(port);
  } catch {
    return [];
  }
}

function stopPid(pid) {
  if (process.platform === 'win32') {
    execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return;
  }
  process.kill(pid, 'SIGTERM');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntilFree(port, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkPortAvailable(port)) return true;
    await sleep(250);
  }
  return false;
}

let failed = false;

for (const target of targets) {
  if (await checkPortAvailable(target.port)) {
    console.log(`[CHECK] TCP port ${target.port} is available.`);
    continue;
  }

  console.log(`[CHECK] TCP port ${target.port} is in use; identifying the listener...`);
  const recognized = await target.isMeterix();
  const pids = pidsForPort(target.port);

  if (!recognized) {
    const pidText = pids.length ? ` PID(s): ${pids.join(', ')}.` : '';
    console.error(`[ERROR] Port ${target.port} is occupied by a process that does not identify as ${target.label}.${pidText}`);
    console.error('[ERROR] Meterix will not terminate an unknown process automatically.');
    failed = true;
    continue;
  }

  if (!pids.length) {
    console.error(`[ERROR] ${target.label} is already responding on port ${target.port}, but its listener PID could not be determined.`);
    failed = true;
    continue;
  }

  console.log(`[RECOVER] Found an existing ${target.label} instance on port ${target.port}. Stopping it before a clean restart...`);
  for (const pid of pids) {
    try {
      stopPid(pid);
      console.log(`[RECOVER] Stopped PID ${pid}.`);
    } catch (error) {
      const detail = String(error?.stderr ?? error?.message ?? error).trim();
      console.error(`[ERROR] Could not stop PID ${pid}${detail ? `: ${detail}` : '.'}`);
      failed = true;
    }
  }

  if (!failed) {
    const free = await waitUntilFree(target.port);
    if (!free) {
      console.error(`[ERROR] Port ${target.port} did not become available after stopping the previous Meterix process.`);
      failed = true;
    } else {
      console.log(`[CHECK] TCP port ${target.port} is now available.`);
    }
  }
}

if (failed) process.exit(1);
console.log('[CHECK] Meterix ports 4000 and 5173 are ready for a clean start.');
