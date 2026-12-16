/*
 * ============================================================================
 *  RADAR BACKEND — EXPRESS + SOCKET.IO SERVER
 * ============================================================================
 * Sets up Express, Socket.IO, static file serving, and health-check route.
 * ============================================================================
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { UI_DIR } = require('./config');
const socketHandlers = require('./socketHandlers');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Serve the built React frontend (index.html, assets, etc.)
app.use(express.static(UI_DIR));

// Root route returns the built frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(UI_DIR, 'index.html'));
});

// Health-check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Attach Socket.IO handlers (serial port control, client connections)
socketHandlers.attachIo(io);

module.exports = {
  app,
  server,
  io,
};
