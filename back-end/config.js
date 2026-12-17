/*
 * ============================================================================
 *  RADAR BACKEND — CONFIGURATION
 * ============================================================================
 * Environment variables are loaded from .env file (via dotenv).
 * Copy .env to .env.local if you need to override values locally.
 * ============================================================================
 */

require('dotenv').config();

// ---------------------------------------------------------------------------
// Serial port configuration
// ---------------------------------------------------------------------------
// Serial port name for the Arduino (e.g. COM3 on Windows, /dev/ttyACM0 on Linux/Mac)
const SERIAL_PORT = process.env.RADAR_PORT || 'COM3';

// Baud rate for serial communication (must match Arduino sketch baudRate)
const BAUD_RATE = parseInt(process.env.RADAR_BAUD || '9600', 10);

// ---------------------------------------------------------------------------
// HTTP server configuration
// ---------------------------------------------------------------------------
// Port for the Express HTTP server and Socket.IO WebSocket server
const HTTP_PORT = parseInt(process.env.HTTP_PORT || '3000', 10);

// ---------------------------------------------------------------------------
// Frontend static file path
// ---------------------------------------------------------------------------
// Path to the built React frontend (served as static files after `npm run build`)
const path = require('path');
const UI_DIR = path.join(__dirname, '..', 'front-end', 'dist');

module.exports = {
  SERIAL_PORT,
  BAUD_RATE,
  HTTP_PORT,
  UI_DIR,
};
