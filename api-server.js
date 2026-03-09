import http from 'node:http';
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

function parseStatusOutput(output) {
  const lines = output.split('\n');
  const overview = {};
  const channels = [];
  const sessions = [];

  let section = '';
  for (const line of lines) {
    if (line.includes('Overview')) {
      section = 'overview';
    } else if (line.includes('Channels')) {
      section = 'channels';
    } else if (line.includes('Sessions')) {
      section = 'sessions';
    } else if (section === 'overview' && line.includes('│')) {
      const parts = line.split('│').filter(p => p.trim());
      if (parts.length === 2) {
        overview[parts[0].trim()] = parts[1].trim();
      }
    } else if (section === 'channels' && line.includes('│')) {
      const parts = line.split('│').filter(p => p.trim());
      if (parts.length === 4) {
        channels.push({
          channel: parts[0].trim(),
          enabled: parts[1].trim(),
          state: parts[2].trim(),
          detail: parts[3].trim()
        });
      }
    } else if (section === 'sessions' && line.includes('│')) {
      const parts = line.split('│').filter(p => p.trim());
      if (parts.length === 5) {
        sessions.push({
          key: parts[0].trim(),
          kind: parts[1].trim(),
          age: parts[2].trim(),
          model: parts[3].trim(),
          tokens: parts[4].trim()
        });
      }
    }
  }

  return {
    overview,
    channels,
    sessions,
    rawOutput: output
  };
}

async function getAgentLogs(sinceTime = null) {
  return new Promise((resolve, reject) => {
    let args = ['/c', 'openclaw', 'logs', '--limit', '50', '--plain'];
    if (sinceTime) {
      args.push('--since', sinceTime);
    }
    console.log('Running command:', args.join(' '));
    const process = spawn('cmd.exe', args);
    
    let output = '';
    let error = '';
    
    process.stdout.on('data', (data) => {
      const str = data.toString();
      output += str;
      console.log('Stdout:', str.substring(0, 200) + (str.length > 200 ? '...' : ''));
    });
    
    process.stderr.on('data', (data) => {
      error += data.toString();
      console.log('Stderr:', error);
    });
    
    process.on('close', (code) => {
      console.log('Command exited with code:', code);
      if (code === 0) {
        resolve(output);
      } else {
        reject(new Error(`Command failed with code ${code}: ${error}`));
      }
    });
  });
}

async function getAgentSessions() {
  return new Promise((resolve, reject) => {
    const userHome = process.env.USERPROFILE || process.env.HOME;
    const sessionsDir = `${userHome}\.openclaw\agents`;
    
    const process = spawn('cmd.exe', ['/c', 'dir', '/s', '/b', `${sessionsDir}\*.jsonl`]);
    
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
        const files = output.trim().split('\n').filter(f => f);
        resolve(files);
      } else {
        reject(new Error(`Command failed with code ${code}: ${error}`));
      }
    });
  });
}

async function getSessionContent(filePath) {
  return new Promise((resolve, reject) => {
    const process = spawn('cmd.exe', ['/c', 'type', filePath]);
    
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
        const lines = output.trim().split('\n').filter(l => l);
        const events = lines.map(line => {
          try {
            return JSON.parse(line);
          } catch (e) {
            return null;
          }
        }).filter(e => e);
        resolve(events);
      } else {
        reject(new Error(`Command failed with code ${code}: ${error}`));
      }
    });
  });
}

async function handleRequest(req, res) {
  if (req.url === '/api/status' && req.method === 'GET') {
    try {
      const output = await getOpenClawStatus();
      const status = parseStatusOutput(output);
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*' // 允许跨域请求
      });
      res.end(JSON.stringify(status));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  } else if (req.url.startsWith('/api/logs') && req.method === 'GET') {
    try {
      const url = new URL('http://localhost' + req.url);
      const sinceTime = url.searchParams.get('since');
      const logs = await getAgentLogs(sinceTime);
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*' // 允许跨域请求
      });
      res.end(JSON.stringify({ logs, timestamp: new Date().toISOString() }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  } else if (req.url.startsWith('/api/sessions') && req.method === 'GET') {
    try {
      const files = await getAgentSessions();
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*' // 允许跨域请求
      });
      res.end(JSON.stringify({ sessions: files }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  } else if (req.url.startsWith('/api/session/') && req.method === 'GET') {
    try {
      const filePath = decodeURIComponent(req.url.replace('/api/session/', ''));
      const events = await getSessionContent(filePath);
      res.writeHead(200, { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*' // 允许跨域请求
      });
      res.end(JSON.stringify({ events }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }
}

const server = http.createServer(handleRequest);
const PORT = 3001;

server.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
});