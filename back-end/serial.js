/*
 * ============================================================================
 *  RADAR BACKEND — SERIAL PORT
 * ============================================================================
 * Opens the Arduino serial port, parses "angle,distance." lines, and emits
 * parsed readings + connection status via Socket.IO.
 * ============================================================================
 */

const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// Serial port state
let serialPort = null; // active SerialPort instance (or null)
let latestReading = null; // { angle, distance, timestamp }
let currentPortName = null;
let currentBaud = null;

// Socket.IO instance (set by backend.js after server creation)
let io = null;

/**
 * Attach a Socket.IO server instance so serial events can be broadcast.
 */
function attachIo(ioInstance) {
  io = ioInstance;
}

/**
 * Open (or re-open) the serial port at the given port/baud.
 */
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

  const parser = serialPort.pipe(new ReadlineParser({ delimiter: '.' }));

  serialPort.open((err) => {
    if (err) {
      console.error(`[Serial] Failed to open ${port}:`, err.message);
      const status = { connected: false, port, error: err.message };
      if (acknowledgeSocket) {
        acknowledgeSocket.emit('serial-status', status);
      } else if (io) {
        io.emit('serial-status', status);
      }
      return;
    }
    console.log(`[Serial] Connected to ${port}`);
    const status = { connected: true, port };
    if (acknowledgeSocket) {
      acknowledgeSocket.emit('serial-status', status);
    } else if (io) {
      io.emit('serial-status', status);
    }
  });

  // Incoming parsed lines: "angle,distance."
  parser.on('data', (rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    const clean = line;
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

    // Broadcast to all connected browser clients
    if (io) {
      io.emit('radar-data', latestReading);
    }
  });

  serialPort.on('error', (err) => {
    console.error('[Serial] Error:', err.message);
    const status = { connected: false, error: err.message };
    if (acknowledgeSocket) acknowledgeSocket.emit('serial-status', status);
    else if (io) io.emit('serial-status', status);
  });

  serialPort.on('close', () => {
    console.log('[Serial] Port closed.');
    if (io) io.emit('serial-status', { connected: false });
  });
}

/**
 * Close the serial port if open.
 */
function closeSerial() {
  if (serialPort && serialPort.isOpen) {
    serialPort.close();
  }
}

module.exports = {
  attachIo,
  openSerial,
  closeSerial,
  get serialPort() {
    return serialPort;
  },
  get latestReading() {
    return latestReading;
  },
  get currentPortName() {
    return currentPortName;
  },
  get currentBaud() {
    return currentBaud;
  },
};
