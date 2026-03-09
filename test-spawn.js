import { spawn } from 'node:child_process';

const process = spawn('cmd.exe', ['/c', 'openclaw-cn', 'status']);

process.stdout.on('data', (data) => {
  console.log('Output:', data.toString());
});

process.stderr.on('data', (data) => {
  console.error('Error:', data.toString());
});

process.on('close', (code) => {
  console.log('Exit code:', code);
});