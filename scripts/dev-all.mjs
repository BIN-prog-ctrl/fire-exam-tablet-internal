import { spawn } from 'node:child_process';

const children = [
  spawn(process.execPath, ['server/index.js'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1'], { stdio: 'inherit' }),
];

function closeChildren() {
  children.forEach((child) => {
    if (!child.killed) child.kill();
  });
}

process.on('SIGINT', () => {
  closeChildren();
  process.exit(0);
});

process.on('SIGTERM', () => {
  closeChildren();
  process.exit(0);
});

children.forEach((child) => child.on('exit', (code) => {
  if (code && code !== 0) {
    closeChildren();
    process.exit(code);
  }
}));
