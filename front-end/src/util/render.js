/*
 * ============================================================================
 *  CANVAS RENDERING
 * ============================================================================
 * Pure canvas drawing operations for the semicircle (half-hemisphere) radar.
 * All functions operate on a 2D rendering context with the origin already
 * translated to the radar centre (camera-aware).
 * ============================================================================
 */

import { BLIP_LIFE } from './constants';

export function drawScanlines(ctx, W, H) {
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  for (let y = 0; y < H; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
}

export function drawGridRings(ctx, gridR, baseHue) {
  const ringStart = Math.PI;
  const ringEnd = 0;
  ctx.strokeStyle = `hsla(${baseHue}, 100%, 50%, 0.15)`;
  ctx.lineWidth = 1;
  for (let frac = 0.25; frac <= 1; frac += 0.25) {
    ctx.beginPath();
    ctx.arc(0, 0, gridR * frac, ringStart, ringEnd, false);
    ctx.stroke();
  }
}

export function drawRadialLines(ctx, gridR, baseHue) {
  ctx.strokeStyle = `hsla(${baseHue}, 100%, 50%, 0.15)`;
  ctx.lineWidth = 1;
  for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 6) {
    const sx = Math.sin(a) * gridR;
    const sy = -Math.cos(a) * gridR;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
}

export function drawOuterRim(ctx, gridR, baseHue) {
  const ringStart = Math.PI;
  const ringEnd = 0;
  ctx.beginPath();
  ctx.arc(0, 0, gridR, ringStart, ringEnd, false);
  ctx.strokeStyle = `hsla(${baseHue}, 100%, 70%, 0.35)`;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawDiameterLine(ctx, gridR, baseHue) {
  ctx.beginPath();
  ctx.moveTo(-gridR, 0);
  ctx.lineTo(gridR, 0);
  ctx.strokeStyle = `hsla(${baseHue}, 100%, 60%, 0.25)`;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawAngleLabels(ctx, gridR, baseHue) {
  ctx.fillStyle = `hsla(${baseHue}, 100%, 70%, 0.5)`;
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 6) {
    const sweepDeg = Math.round(((Math.PI / 2 - a) * 180) / Math.PI);
    if (sweepDeg < 15 || sweepDeg > 165) continue;
    const labelR = gridR * 1.12;
    const lx = Math.sin(a) * labelR;
    const ly = -Math.cos(a) * labelR;
    ctx.fillText(sweepDeg + '°', lx, ly);
  }
}

export function drawDistanceLabels(ctx, gridR, baseHue) {
  const labelY = -12;
  const distLabels = [
    { x: -gridR, d: 40, align: 'right' },
    { x: -gridR * 0.75, d: 30, align: 'right' },
    { x: -gridR * 0.5, d: 20, align: 'right' },
    { x: -gridR * 0.25, d: 10, align: 'right' },
    { x: 0, d: 0, align: 'center' },
    { x: gridR * 0.25, d: 10, align: 'left' },
    { x: gridR * 0.5, d: 20, align: 'left' },
    { x: gridR * 0.75, d: 30, align: 'left' },
    { x: gridR, d: 40, align: 'left' },
  ];
  ctx.fillStyle = `hsla(${baseHue}, 100%, 70%, 0.5)`;
  ctx.font = '12px monospace';
  ctx.textBaseline = 'middle';
  distLabels.forEach(({ x, d, align }) => {
    ctx.textAlign = align;
    ctx.fillText(d + 'cm', x, labelY);
  });
}

export function drawBlips(ctx, blips, gridR, baseHue, beamHue) {
  for (const b of blips) {
    if (b.y > 0 || Math.hypot(b.x, b.y) > gridR) continue;

    const active = b.activeTimer > 0;
    const baseSize = active ? 6 : 3;
    const pulse = active ? 1 + 0.5 * Math.sin(b.activeTimer * 30) : 1;
    const size = baseSize * pulse;
    const lifeFactor = Math.max(0, Math.min(1, b.life / BLIP_LIFE));
    const alpha = active ? 1.0 : 0.45 * lifeFactor;
    const hue = (baseHue + (active ? 60 : 0)) % 360;
    const sat = active ? 100 : 70;
    const light = active ? 80 : 50;
    const color = `hsla(${hue},${sat}%,${light}%,${alpha})`;
    const glow = 20 * (active ? 1.5 : 0.5) * lifeFactor;

    ctx.fillStyle = color;
    ctx.shadowBlur = glow;
    ctx.shadowColor = `hsla(${hue},100%,70%,${alpha})`;
    ctx.beginPath();
    ctx.arc(b.x, b.y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Expanding ring when active
    if (active) {
      const ringAge = 0.5 - b.activeTimer;
      const ringRadius = size + ringAge * 20;
      const ringAlpha = 1 - ringAge / 0.5;
      ctx.strokeStyle = `hsla(${hue},100%,70%,${ringAlpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawBeam(ctx, gridR, beamAngle, beamWidth, beamHue) {
  const halfW = beamWidth / 2;
  const start = beamAngle - halfW;
  const end = beamAngle + halfW;
  const arcStart = -end;
  const arcEnd = -start;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, gridR, arcStart, arcEnd, false);
  ctx.closePath();

  // Beam fill
  ctx.fillStyle = `hsla(${beamHue},100%,50%,0.07)`;
  ctx.fill();

  // Beam edge
  ctx.strokeStyle = `hsla(${beamHue},100%,70%,0.35)`;
  ctx.lineWidth = 1;
  ctx.shadowBlur = 20 * 0.6;
  ctx.shadowColor = `hsl(${beamHue},100%,50%)`;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Leading sweep line
  const leadX = Math.cos(beamAngle) * gridR;
  const leadY = -Math.sin(beamAngle) * gridR;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(leadX, leadY);
  ctx.strokeStyle = `hsl(${beamHue},100%,85%)`;
  ctx.lineWidth = 3;
  ctx.shadowBlur = 20 * 1.2;
  ctx.shadowColor = `hsl(${beamHue},100%,60%)`;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Hub at centre
  ctx.fillStyle = `hsl(${beamHue},100%,70%)`;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
}

export function drawVignette(ctx, W, H, cx, cy) {
  const grad = ctx.createRadialGradient(
    cx, cy, Math.min(W, H) * 0.25,
    cx, cy, Math.max(W, H) * 0.9
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}
