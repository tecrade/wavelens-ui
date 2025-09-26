import dgram from 'dgram';
import { WebSocketServer, WebSocket } from 'ws';
import express from 'express';
import cors from 'cors';

// Configuration
const UDP_PORT = 4210;  // ESP32 sends to this port
const WS_PORT = 3001;   // WebSocket server port
const HTTP_PORT = 3002; // HTTP server port (for health check)
const UDP_HOST = '0.0.0.0'; // Listen on all interfaces

// Create servers
const udpServer = dgram.createSocket('udp4');
const app = express();
const wss = new WebSocketServer({ port: WS_PORT });

// Middleware
app.use(cors());
app.use(express.json());

// Store latest gesture and connected clients
let latestGesture = 'NONE';
let lastGestureTime = Date.now();
const connectedClients = new Set();

// WebSocket Server - Forward gestures to React app
wss.on('connection', (ws) => {
  console.log('React app connected via WebSocket');
  connectedClients.add(ws);
  
  // Send current gesture immediately
  ws.send(JSON.stringify({ gesture: latestGesture, timestamp: lastGestureTime }));
  
  ws.on('close', () => {
    console.log('React app disconnected');
    connectedClients.delete(ws);
  });
  
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    connectedClients.delete(ws);
  });
});

// UDP Server - Receive gestures from ESP32
udpServer.on('message', (message, remote) => {
  const gesture = message.toString().trim();
  console.log(`Received UDP gesture from ${remote.address}:${remote.port}: "${gesture}"`);
  
  // Update latest gesture
  latestGesture = gesture;
  lastGestureTime = Date.now();
  
  // Broadcast to all connected WebSocket clients
  const messageData = JSON.stringify({ 
    gesture: latestGesture, 
    timestamp: lastGestureTime,
    source: 'ESP32'
  });
  
  connectedClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(messageData);
    }
  });
  
  console.log(`Broadcasted gesture "${gesture}" to ${connectedClients.size} clients`);
});

udpServer.on('error', (err) => {
  console.error('UDP Server error:', err);
});

udpServer.on('listening', () => {
  const address = udpServer.address();
  console.log(`UDP Server listening on ${address.address}:${address.port}`);
});

// HTTP Server - Health check and fallback
app.get('/api/gesture', (req, res) => {
  res.setHeader('Content-Type', 'text/plain');
  res.send(latestGesture);
  console.log(`HTTP fallback: returning gesture "${latestGesture}"`);
});

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    latestGesture, 
    lastUpdate: new Date(lastGestureTime).toISOString(),
    connectedClients: connectedClients.size,
    uptime: process.uptime()
  });
});

// Start servers
udpServer.bind(UDP_PORT, UDP_HOST, () => {
  console.log(`UDP Server started on ${UDP_HOST}:${UDP_PORT}`);
});

app.listen(HTTP_PORT, () => {
  console.log(`HTTP Server started on port ${HTTP_PORT}`);
});

console.log(`WebSocket Server started on port ${WS_PORT}`);
console.log(`React app should connect to: ws://localhost:${WS_PORT}`);
console.log(`ESP32 should send UDP to: ANY_INTERFACE:${UDP_PORT} (listening on all interfaces)`);
console.log(`UDP Server will listen on: ${UDP_HOST}:${UDP_PORT}`);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down servers...');
  udpServer.close();
  wss.close();
  process.exit(0);
});
