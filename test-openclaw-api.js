import http from 'node:http';

const paths = [
  '/api/status',
  '/api/v1/agents',
  '/api/agents',
  '/status',
  '/api'
];

async function testPath(path) {
  return new Promise((resolve) => {
    const options = {
      hostname: '127.0.0.1',
      port: 18789,
      path: path,
      method: 'GET',
      headers: {
        'Authorization': 'Bearer c9f52ccb67edeac897c753c7a1b2f803b020d03272a5135b'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        resolve({
          path: path,
          status: res.statusCode,
          contentLength: data.length,
          isJson: data.trim().startsWith('{') || data.trim().startsWith('[')
        });
      });
    });

    req.on('error', (e) => {
      resolve({
        path: path,
        error: e.message
      });
    });

    req.end();
  });
}

async function runTests() {
  console.log('Testing OpenClaw API paths...');
  const results = await Promise.all(paths.map(testPath));
  results.forEach(result => {
    console.log(`Path: ${result.path}`);
    if (result.error) {
      console.log(`  Error: ${result.error}`);
    } else {
      console.log(`  Status: ${result.status}`);
      console.log(`  Content Length: ${result.contentLength}`);
      console.log(`  Is JSON: ${result.isJson}`);
    }
    console.log('---');
  });
}

runTests();