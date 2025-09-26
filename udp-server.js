const dgram = require('dgram');
const express = require('express');
const cors = require('cors');

// UDP Server Configuration
const UDP_PORT = 12345;
const HTTP_PORT = 3001;

// Create UDP server
const udpServer = dgram.createSocket('udp4');
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Store latest gesture
let latestGesture = 'NONE';
let lastGestureTime = Date.now();

// UDP Server - Receive gestures from ESP32
udpServer.on('message', (message, remote) => {
  const gesture = message.toString().trim();
  console.log(`Received UDP gesture from ${remote.address}:${remote.port}: "${gesture}"`);
  
  // Update latest gesture
  latestGesture = gesture;
  lastGestureTime = Date.now();
});

udpServer.on('error', (err) => {
  console.error('UDP Server error:', err);
});

udpServer.on('listening', () => {
  const address = udpServer.address();
  console.log(`UDP Server listening on ${address.address}:${address.port}`);
});

// HTTP Server - Serve gestures to React app
app.get('/api/gesture', (req, res) => {
  // Return latest gesture as plain text (matching ESP32 format)
  res.setHeader('Content-Type', 'text/plain');
  res.send(latestGesture);
  console.log(`HTTP request: returning gesture "${latestGesture}"`);
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    latestGesture, 
    lastUpdate: new Date(lastGestureTime).toISOString(),
    uptime: process.uptime()
  });
});

// Start servers
udpServer.bind(UDP_PORT, () => {
  console.log(`UDP Server started on port ${UDP_PORT}`);
});

app.listen(HTTP_PORT, () => {
  console.log(`HTTP Server started on port ${HTTP_PORT}`);
  console.log(`React app should connect to: http://localhost:${HTTP_PORT}/api/gesture`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down servers...');
  udpServer.close();
  process.exit(0);
});
