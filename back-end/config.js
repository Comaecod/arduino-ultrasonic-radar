/*
 * ============================================================================
 *  RADAR BACKEND — CONFIGURATION
 * ============================================================================
 * Environment variables (optional) with sensible defaults.
 * ============================================================================
 */

// Serial port
const SERIAL_PORT = process.env.RADAR_PORT || 'COM3';
const BAUD_RATE = parseInt(process.env.RADAR_BAUD || '9600', 10);

// HTTP server
const HTTP_PORT = parseInt(process.env.HTTP_PORT || '3000', 10);

// Path to the built React frontend (served as static files after `npm run build`)
const UI_DIR = require('path').join(__dirname, '..', 'front-end', 'dist');

module.exports = {
  SERIAL_PORT,
  BAUD_RATE,
  HTTP_PORT,
  UI_DIR,
};
