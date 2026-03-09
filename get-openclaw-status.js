import { spawn } from 'node:child_process';

function getOpenClawStatus() {
  return new Promise((resolve, reject) => {
    const process = spawn('cmd.exe', ['/c', 'openclaw', 'status']);
    
    let output = '';
    let error = '';
    
    process.stdout.on('data', (data) => {
      output += data.toString();
    });
    
    process.stderr.on('data', (data) => {
      error += data.toString();
    });
    
    process.on('close', (code) => {
      if (code === 0) {
        resolve(output);
      } else {
        reject(new Error(`Command failed with code ${code}: ${error}`));
      }
    });
  });
}

async function main() {
  try {
    const status = await getOpenClawStatus();
    console.log('OpenClaw Status:');
    console.log(status);
  } catch (err) {
    console.error('Error:', err);
  }
}

main();