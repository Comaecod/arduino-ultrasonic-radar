/*
 * ============================================================================
 *  MATH UTILITIES
 * ============================================================================
 * Pure functions for angle conversion, coordinate transforms, and clamping.
 * No React dependencies — safe to test in isolation.
 * ============================================================================
 */

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

export function worldToAngle(x, y) {
  let a = Math.atan2(-y, x);
  if (a < 0) a += 2 * Math.PI;
  return a;
}

export function screenToWorld(sx, sy, cx, cy, camX, camY) {
  return { x: (sx - cx) + camX, y: (sy - cy) + camY };
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function normalizeAngle(a) {
  while (a < 0) a += 2 * Math.PI;
  while (a >= 2 * Math.PI) a -= 2 * Math.PI;
  return a;
}
