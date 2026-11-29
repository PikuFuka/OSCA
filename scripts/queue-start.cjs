const net = require('net');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const HOST = '127.0.0.1';
const PORT = 3306;
const BACKEND_DIR = path.resolve(__dirname, '..', 'backend');
const XAMPP_PHP = 'C:\\xampp\\php\\php.exe';
const PHP_BIN = fs.existsSync(XAMPP_PHP) ? XAMPP_PHP : 'php';

function isPortOpen() {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(PORT, HOST);
  });
}

async function waitForMysql(maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    if (await isPortOpen()) {
      return true;
    }
    if (i === 0) {
      console.log(`[queue] Waiting for MySQL on ${HOST}:${PORT}...`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function runArtisanSync(args, label) {
  const res = spawnSync(PHP_BIN, ['artisan', ...args], {
    cwd: BACKEND_DIR,
    encoding: 'utf8',
  });
  if (res.status !== 0) {
    console.warn(`[queue] ${label} warning:`, (res.stderr || res.stdout || '').trim());
  } else if (res.stdout && res.stdout.trim()) {
    console.log(`[queue] ${label}: ${res.stdout.trim().split('\n').pop()}`);
  }
}

async function main() {
  const mysqlReady = await waitForMysql();
  if (!mysqlReady) {
    console.error(`[queue] Timed out waiting for MySQL on ${HOST}:${PORT}.`);
    process.exit(1);
  }

  // Apply any pending migrations automatically so new tables (e.g. background_jobs) always exist
  runArtisanSync(['migrate', '--force'], 'migrate');

  // Ensure public storage symlink exists
  const storageLink = path.join(BACKEND_DIR, 'public', 'storage');
  if (!fs.existsSync(storageLink)) {
    runArtisanSync(['storage:link'], 'storage:link');
  }

  let shuttingDown = false;
  let worker = null;

  const startWorker = () => {
    if (shuttingDown) return;
    console.log('[queue] Starting Laravel queue worker...');
    worker = spawn(
      PHP_BIN,
      ['artisan', 'queue:work', '--sleep=1', '--tries=3', '--timeout=600'],
      {
        cwd: BACKEND_DIR,
        stdio: 'inherit',
      }
    );

    worker.on('exit', (code) => {
      if (shuttingDown) {
        process.exit(0);
      }
      console.warn(`[queue] Worker exited (code ${code}). Restarting in 3s...`);
      setTimeout(startWorker, 3000);
    });

    worker.on('error', (err) => {
      console.error(`[queue] Failed to spawn worker: ${err.message}`);
      if (!shuttingDown) {
        setTimeout(startWorker, 5000);
      }
    });
  };

  const shutdown = () => {
    shuttingDown = true;
    if (worker) {
      worker.kill();
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  startWorker();
}

main();
