/*
 * ============================================================================
 *  BLIP LOGIC
 * ============================================================================
 * Pure functions for blip creation, lifetime decay, ping detection,
 * random spawning, serial insertion, and nearest-removal.
 * ============================================================================
 */

import { worldToAngle, degToRad, clamp } from './math';
import { BLIP_LIFE, MAX_DISTANCE_CM } from './constants';

/**
 * Create a new blip at world coordinates (x, y).
 */
export function createBlip(x, y, opts = {}) {
  const a = worldToAngle(x, y);
  return {
    x,
    y,
    angle: a,
    distance: opts.distance || 0,
    source: opts.source || 'manual',
    activeTimer: 0,
    pingedForward: false,
    pingedBackward: false,
    life: BLIP_LIFE,
  };
}

/**
 * Spawn a random simulated blip within the radar semicircle.
 */
export function spawnRandomBlip(W, H, angleStart, angleEnd, radiusPct) {
  const RADIUS = Math.min(W, H) * (radiusPct / 100);
  const r = Math.random() * RADIUS;
  const a = angleStart + Math.random() * (angleEnd - angleStart);
  const x = Math.cos(a) * r;
  const y = -Math.sin(a) * r;
  return createBlip(x, y, { source: 'auto' });
}

/**
 * Insert a blip from live serial data. Returns the blip or null if invalid.
 */
export function insertSerialBlip(deg, distanceCm, W, H, radiusPct) {
  // Ignore zero or invalid distances — they plot at the radar origin (center)
  if (!distanceCm || distanceCm <= 0) return null;

  const aDeg = clamp(deg, 0, 180);
  const a = degToRad(aDeg);
  const RADIUS = Math.min(W, H) * (radiusPct / 100);
  const scale = RADIUS / MAX_DISTANCE_CM;
  const r = Math.min(distanceCm, MAX_DISTANCE_CM) * scale;
  const x = Math.cos(a) * r;
  const y = -Math.sin(a) * r;
  if (y > 0 || Math.hypot(x, y) > RADIUS) return null;
  return createBlip(x, y, { source: 'serial', distance: distanceCm });
}

/**
 * Remove the blip nearest to a world point (right-click). Returns the removed blip.
 */
export function removeNearest(blips, wx, wy) {
  if (blips.length === 0) return null;
  let nearest = null;
  let dmin = Infinity;
  for (const b of blips) {
    const d = Math.hypot(b.x - wx, b.y - wy);
    if (d < dmin) {
      dmin = d;
      nearest = b;
    }
  }
  const idx = blips.indexOf(nearest);
  if (idx > -1) blips.splice(idx, 1);
  return nearest;
}

/**
 * Update a single blip for one frame: ping detection, timer decay, life decay.
 * Returns false if the blip's lifetime has expired (should be removed).
 */
export function updateBlip(b, dt, beamAngle, beamDir) {
  // Ping when sweep reaches this blip's angle
  if (beamDir === 1) {
    if (!b.pingedForward && beamAngle >= b.angle) {
      b.activeTimer = 0.5;
      b.pingedForward = true;
    }
    if (b.pingedForward && beamAngle < b.angle) {
      b.pingedForward = false;
    }
  } else {
    if (!b.pingedBackward && beamAngle <= b.angle) {
      b.activeTimer = 0.5;
      b.pingedBackward = true;
    }
    if (b.pingedBackward && beamAngle > b.angle) {
      b.pingedBackward = false;
    }
  }

  // Decay the active timer
  if (b.activeTimer > 0) {
    b.activeTimer -= dt;
    if (b.activeTimer < 0) b.activeTimer = 0;
  }

  // Decay blip lifetime
  b.life -= dt;

  return b.life > 0;
}
