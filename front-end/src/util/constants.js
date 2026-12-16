/*
 * ============================================================================
 *  RADAR CONSTANTS
 * ============================================================================
 */

export const ANGLE_START = (15 * Math.PI) / 180; // 15°
export const ANGLE_END = (165 * Math.PI) / 180;  // 165°
export const DEFAULT_SWEEP_SPEED = 0.4;          // rad/s — matches slider max (400 / 1000)
export const DEFAULT_BEAM_WIDTH = 0.3;           // rad (~18°)
export const DEFAULT_RADIUS_PCT = 45;            // % of min(W,H)
export const DEFAULT_SPAWN_RATE = 4;             // blips / second
export const DEFAULT_BASE_HUE = 180;             // cyan-ish grid / blip hue
export const DEFAULT_BEAM_HUE = 120;             // green-ish sweep beam
export const DEFAULT_SERIAL_PORT = 'COM3';
export const BLIP_LIFE = 3.0;                    // seconds before blip fades away
export const MAX_DISTANCE_CM = 40;               // max range for cm->pixel scale
export const MIN_VALID_DISTANCE = 2;             // cm, below this is invalid
