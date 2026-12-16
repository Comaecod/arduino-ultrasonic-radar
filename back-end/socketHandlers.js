/*
 * ============================================================================
 *  RADAR BACKEND — SOCKET.IO HANDLERS
 * ============================================================================
 * Client connections and serial-port control events from the UI.
 * ============================================================================
 */

const serial = require('./serial');

let io = null;

/**
 * Attach the Socket.IO server instance and register connection handlers.
 */
function attachIo(ioInstance) {
  io = ioInstance;
  serial.attachIo(ioInstance);

  io.on('connection', onConnection);
}

/**
 * Handle a new browser client connection.
 */
function onConnection(socket) {
  console.log('[Socket] Client connected:', socket.id);

  // Send the most recent reading immediately so a new client isn't idle
  if (serial.latestReading) {
    socket.emit('radar-data', serial.latestReading);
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
    const newBaud = parseInt(baud, 10) || 9600;
    console.log(`[Socket] Requested serial port: ${port} @ ${newBaud}`);
    serial.openSerial(port, newBaud, socket);
  });

  // Client asks to close the serial port (when switching to Demo Mode)
  socket.on('serial-disconnect', () => {
    console.log('[Socket] Requested serial disconnect');
    serial.closeSerial();
    // Notify all clients that serial is disconnected
    if (io) io.emit('serial-status', { connected: false });
  });

  socket.on('disconnect', () => {
    console.log('[Socket] Client disconnected:', socket.id);
  });
}

module.exports = {
  attachIo,
};
