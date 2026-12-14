/*
 * ============================================================================
 *  RADAR SERVER — Node.js backend
 * ============================================================================
 *
 * Responsibilities:
 *   1. Open the serial port that the Arduino is attached to.
 *   2. Parse the "angle,distance." stream coming from the Arduino.
 *   3. Serve the radar UI (HTML/CSS/JS) over HTTP.
 *   4. Broadcast parsed radar readings to connected browser clients via
 *      WebSocket (Socket.IO) so the sweep can plot real detections.
 *
 * Usage:
 *   npm install
 *   npm start        (or: node server.js)
 *
 * Environment variables (optional):
 *   RADAR_PORT     Serial port name, e.g. COM5 (Windows) or /dev/ttyACM0 (Linux)
 *   RADAR_BAUD     Baud rate, default 9600
 *   HTTP_PORT      Web server port, default 3000
 *
 * Serial control from the UI:
 *   The browser can emit a 'serial-connect' Socket.IO event with
 *   { port, baud } to (re)open a specific serial port at runtime.
 *
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// 1. DEPENDENCIES
// ---------------------------------------------------------------------------
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const path = require('path');

// ---------------------------------------------------------------------------
// 2. CONFIGURATION (from environment or defaults)
// ---------------------------------------------------------------------------
const SERIAL_PORT = process.env.RADAR_PORT || 'COM3';
const BAUD_RATE = parseInt(process.env.RADAR_BAUD || '9600', 10);
const HTTP_PORT = parseInt(process.env.HTTP_PORT || '3000', 10);

// Path to the UI folder (served as static files)
const UI_DIR = path.join(__dirname, '..', 'ui');

// ---------------------------------------------------------------------------
// 3. EXPRESS + SOCKET.IO SETUP
// ---------------------------------------------------------------------------
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Serve the radar UI (index.html, css/, js/)
app.use(express.static(UI_DIR));

// Root route returns the UI
app.get('/', (req, res) => {
  res.sendFile(path.join(UI_DIR, 'index.html'));
});

// Health-check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', serialPort: SERIAL_PORT, baud: BAUD_RATE });
});

// ---------------------------------------------------------------------------
// 4. SERIAL PORT STATE
// ---------------------------------------------------------------------------
let serialPort = null; // active SerialPort instance (or null)
let latestReading = null; // { angle, distance, timestamp }
let currentPortName = SERIAL_PORT;
let currentBaud = BAUD_RATE;
let arduinoConfirmed = false; // true only after valid Arduino data received
let serialConfirmTimeout = null; // timeout waiting for Arduino data

// ---------------------------------------------------------------------------
// 5. SERIAL PORT CONNECTION LOGIC
// ---------------------------------------------------------------------------
function openSerial(port, baud, acknowledgeSocket = null) {
  currentPortName = port;
  currentBaud = baud;

  // Close existing port if open
  if (serialPort && serialPort.isOpen) {
    serialPort.close();
  }

  console.log(`[Serial] Opening ${port} @ ${baud} baud...`);

  serialPort = new SerialPort({
    path: port,
    baudRate: baud,
    autoOpen: false,
  });

  const parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));

  serialPort.open((err) => {
    if (err) {
      console.error(`[Serial] Failed to open ${port}:`, err.message);
      if (acknowledgeSocket) {
        acknowledgeSocket.emit('serial-status', {
          connected: false,
          port,
          error: err.message,
        });
      } else {
        io.emit('serial-status', {
          connected: false,
          port,
          error: err.message,
        });
      }
      return;
    }
    console.log(`[Serial] Port ${port} opened, waiting for Arduino data...`);
    // Do NOT mark connected yet — wait for valid Arduino data
    arduinoConfirmed = false;
    // If no valid Arduino data in 5 seconds, mark disconnected
    serialConfirmTimeout = setTimeout(() => {
      if (!arduinoConfirmed) {
        console.log('[Serial] No Arduino data received within 5s, marking disconnected');
        arduinoConfirmed = false;
        io.emit('serial-status', { connected: false, port });
      }
    }, 5000);
  });

  // Incoming parsed lines: "angle,distance."
  parser.on('data', (rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    // Arduino ends each reading with '.', e.g. "45,27."
    const clean = line.endsWith('.') ? line.slice(0, -1) : line;
    const parts = clean.split(',');

    if (parts.length !== 2) return;

    const angle = parseFloat(parts[0]);
    const distance = parseFloat(parts[1]);

    if (isNaN(angle) || isNaN(distance)) return;

    latestReading = {
      angle,
      distance,
      timestamp: Date.now(),
    };

    // Confirm Arduino on first valid data reading
    if (!arduinoConfirmed) {
      arduinoConfirmed = true;
      if (serialConfirmTimeout) {
        clearTimeout(serialConfirmTimeout);
        serialConfirmTimeout = null;
      }
      console.log('[Serial] Arduino confirmed - valid data received');
      io.emit('serial-status', { connected: true, port: currentPortName });
    }

    // Broadcast to all connected browser clients
    io.emit('radar-data', latestReading);
  });

  serialPort.on('error', (err) => {
    console.error('[Serial] Error:', err.message);
    const status = { connected: false, error: err.message };
    if (acknowledgeSocket) acknowledgeSocket.emit('serial-status', status);
    else io.emit('serial-status', status);
  });

  serialPort.on('close', () => {
    console.log('[Serial] Port closed.');
    arduinoConfirmed = false;
    if (serialConfirmTimeout) {
      clearTimeout(serialConfirmTimeout);
      serialConfirmTimeout = null;
    }
    io.emit('serial-status', { connected: false });
  });
}

// ---------------------------------------------------------------------------
// 6. SOCKET.IO — CLIENT CONNECTIONS & CONTROL
// ---------------------------------------------------------------------------
io.on('connection', (socket) => {
  console.log('[Socket] Client connected:', socket.id);

  // Send the most recent reading immediately so a new client isn't idle
  if (latestReading) {
    socket.emit('radar-data', latestReading);
  }

  // Client asks to (re)open a specific serial port (from the UI input)
  socket.on('serial-connect', ({ port, baud } = {}) => {
    if (!port) {
      socket.emit('serial-status', {
        connected: false,
        error: 'No port specified',
      });
      return;
    }
    const newBaud = parseInt(baud, 10) || BAUD_RATE;
    console.log(`[Socket] Requested serial port: ${port} @ ${newBaud}`);
    openSerial(port, newBaud, socket);
  });

  // Client asks to close the serial port (when switching to Demo Mode)
  socket.on('serial-disconnect', () => {
    console.log('[Socket] Requested serial disconnect');
    if (serialPort && serialPort.isOpen) {
      serialPort.close((err) => {
        if (err) {
          console.error('[Serial] Close error:', err.message);
        } else {
          console.log('[Serial] Port closed by client request');
        }
      });
    }
    // Notify all clients that serial is disconnected
    io.emit('serial-status', { connected: false });
  });

  socket.on('disconnect', () => {
    console.log('[Socket] Client disconnected:', socket.id);
  });
});

// ---------------------------------------------------------------------------
// 7. START THE HTTP SERVER
// ---------------------------------------------------------------------------
server.listen(HTTP_PORT, () => {
  console.log('============================================================');
  console.log(`  Radar server running at http://localhost:${HTTP_PORT}`);
  console.log(`  Serial port: ${SERIAL_PORT} @ ${BAUD_RATE} baud`);
  console.log('============================================================');
});

// Graceful shutdown on Ctrl+C
process.on('SIGINT', () => {
  console.log('\n[Server] Shutting down...');
  if (serialPort && serialPort.isOpen) {
    serialPort.close();
  }
  server.close(() => {
    console.log('[Server] Closed.');
    process.exit(0);
  });
});
