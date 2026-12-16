/*
 * ============================================================================
 *  RADAR SERVER — Node.js backend entry point (back-end)
 * ============================================================================
 *
 * Responsibilities:
 *   1. Open the serial port that the Arduino is attached to.
 *   2. Parse the "angle,distance." stream coming from the Arduino.
 *   3. Serve the built React frontend (front-end/dist) over HTTP.
 *   4. Broadcast parsed radar readings to connected browser clients via
 *      WebSocket (Socket.IO) so the sweep can plot real detections.
 *
 * Usage:
 *   cd back-end
 *   npm install
 *   npm start        (or: node backend.js)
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

const { SERIAL_PORT, BAUD_RATE, HTTP_PORT } = require('./config');
const { server, io } = require('./server');
const serial = require('./serial');

// Auto-connect to the default serial port on startup
serial.openSerial(SERIAL_PORT, BAUD_RATE);

// ---------------------------------------------------------------------------
// START THE HTTP SERVER
// ---------------------------------------------------------------------------
server.listen(HTTP_PORT, () => {
  console.log('============================================================');
  console.log(`  Radar backend running at http://localhost:${HTTP_PORT}`);
  console.log(`  Serial port: ${SERIAL_PORT} @ ${BAUD_RATE} baud`);
  console.log('============================================================');
});

// Graceful shutdown on Ctrl+C
process.on('SIGINT', () => {
  console.log('\n[Server] Shutting down...');
  serial.closeSerial();
  server.close(() => {
    console.log('[Server] Closed.');
    process.exit(0);
  });
});
