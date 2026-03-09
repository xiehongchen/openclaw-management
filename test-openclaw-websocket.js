import WebSocket from 'ws';

const token = 'c9f52ccb67edeac897c753c7a1b2f803b020d03272a5135b';

const ws = new WebSocket('ws://127.0.0.1:18789');

ws.on('open', function open() {
  console.log('WebSocket connected');
});

ws.on('message', function incoming(data) {
  const message = JSON.parse(data.toString());
  console.log('Received:', message);
  
  if (message.event === 'connect.challenge') {
    const challengeResponse = {
      type: 'event',
      event: 'connect.challenge',
      payload: {
        nonce: message.payload.nonce,
        token: token
      }
    };
    console.log('Sending challenge response:', challengeResponse);
    ws.send(JSON.stringify(challengeResponse));
  } else if (message.event === 'connect.established') {
    console.log('Connection established!');
    // Request agent status
    const statusRequest = {
      type: 'event',
      event: 'status.get',
      payload: {}
    };
    console.log('Sending status request:', statusRequest);
    ws.send(JSON.stringify(statusRequest));
  } else if (message.event === 'status.update') {
    console.log('Agent status update:', message.payload);
  }
});

ws.on('error', function error(err) {
  console.error('WebSocket error:', err);
});

ws.on('close', function close() {
  console.log('WebSocket disconnected');
});