/*
 * ============================================================================
 *  NEON RADAR UI — APP LOGIC (hooks/useRadar.js)
 * ============================================================================
 * Radar canvas logic orchestrated from pure utilities in src/util/:
 *   - constants.js   — radar constants & defaults
 *   - math.js        — angle conversion, coordinate transforms, clamping
 *   - blip.js        — blip lifecycle (create, update, spawn, insert, remove)
 *   - render.js      — all canvas drawing operations
 * ============================================================================
 */

import {
  useRef,
  useState,
  useEffect,
  useCallback,
} from 'react';

import {
  ANGLE_START,
  ANGLE_END,
  DEFAULT_SWEEP_SPEED,
  DEFAULT_BEAM_WIDTH,
  DEFAULT_RADIUS_PCT,
  DEFAULT_SPAWN_RATE,
  DEFAULT_BASE_HUE,
  DEFAULT_BEAM_HUE,
  DEFAULT_SERIAL_PORT,
} from '../util/constants';

import {
  screenToWorld,
} from '../util/math';

import {
  createBlip,
  spawnRandomBlip,
  insertSerialBlip,
  updateBlip,
} from '../util/blip';

import {
  drawScanlines,
  drawGridRings,
  drawRadialLines,
  drawOuterRim,
  drawDiameterLine,
  drawAngleLabels,
  drawDistanceLabels,
  drawBlips,
  drawBeam,
  drawVignette,
} from '../util/render';

/**
 * useRadar
 * --------
 * Encapsulates ALL radar canvas logic. Orchestrates pure utilities from
 * src/util/ and manages React refs/state for the animation loop.
 *
 * Params:
 *   canvasRef   — ref to the <canvas id="c" />
 *   socket      — Socket.IO client instance (ref) from useSocket
 *   syncedToServo — when true, beam angle comes from Arduino serial data
 *   onModeChange  — callback fired when mode switches (arduino <-> demo)
 *
 * Returns:
 *   radarStats   — { fps, blipCount, sweepDeg, serialInfo, connStatusText,
 *                    connStatusClass, mode, badgeText, badgeClass }
 *   setParam     — (id, value, transform) => update a user-tunable param
 *   setSerialPort— (value) => update serial port input value
 *   connectArduino — () => optimistic connect + emit serial-connect
 *   switchToDemo — () => disconnect serial + switch to demo mode
 *   resize       — () => recompute canvas size & camera
 */
export function useRadar(canvasRef, socket, syncedToServo = false, onModeChange) {
  // --------------------------------------------------------------------------
  // 1. DISPLAY STATE (React state — triggers re-renders for the Stats panel)
  // --------------------------------------------------------------------------
  const [radarStats, setRadarStats] = useState({
    fps: 0,
    blipCount: 0,
    sweepDeg: 0,
    serialInfo: '—',
    connStatusText: 'Arduino: disconnected',
    connStatusClass: 'status',
    mode: 'demo',
    badgeText: 'Demo Mode',
    badgeClass: 'mode-badge mode-badge-demo',
  });

  // --------------------------------------------------------------------------
  // 2. REFS (mutable, updated imperatively inside the animation loop —
  //    no React re-render needed for canvas drawing)
  // --------------------------------------------------------------------------
  const ctxRef = useRef(null);

  // Canvas size & camera
  const sizeRef = useRef({ W: 0, H: 0, cx: 0, cy: 0 });
  const camRef = useRef({ x: 0, y: 0 });

  // Pan interaction
  const dragRef = useRef({ dragging: false, lastMouse: null });

  // State
  const blipsRef = useRef([]);
  const sweepRef = useRef({ angle: ANGLE_START, dir: 1 });
  const spawnAccumRef = useRef(0);

  const serialRef = useRef({ connected: false, portName: DEFAULT_SERIAL_PORT });
  const modeRef = useRef('demo');

  // FPS bookkeeping
  const fpsRef = useRef({ frameCount: 0, accum: 0, lastTime: performance.now() });

  // Params (bound to UI sliders)
  const paramsRef = useRef({
    sweepSpeed: DEFAULT_SWEEP_SPEED,
    angleStart: ANGLE_START,
    angleEnd: ANGLE_END,
    beamWidth: DEFAULT_BEAM_WIDTH,
    radiusPct: DEFAULT_RADIUS_PCT,
    spawnRate: DEFAULT_SPAWN_RATE,
    baseHue: DEFAULT_BASE_HUE,
    beamHue: DEFAULT_BEAM_HUE,
    serialPort: DEFAULT_SERIAL_PORT,
  });

  // Latest angle reported by the Arduino servo (radians). Used when synced.
  const servoAngleRef = useRef(ANGLE_START);
  const prevServoAngleRef = useRef(ANGLE_START);

  // Keep latest syncedToServo in a ref so the animation loop ([] deps) reads it fresh.
  const syncedRef = useRef(syncedToServo);
  syncedRef.current = syncedToServo;

  // --------------------------------------------------------------------------
  // 3. SOCKET HANDLERS
  // --------------------------------------------------------------------------
  useEffect(() => {
    const sock = socket.current;
    if (!sock) return;

    sock.on('radar-data', (data) => {
      if (!data || typeof data.angle !== 'number') return;
      const { W, H } = sizeRef.current;
      const b = insertSerialBlip(data.angle, data.distance, W, H, paramsRef.current.radiusPct);
      if (b) blipsRef.current.push(b);
      servoAngleRef.current = (data.angle * Math.PI) / 180;
    });

    sock.on('serial-status', (status) => {
      setSerialConnected(!!status.connected, status.port);
    });

    return () => {
      sock.off('radar-data');
      sock.off('serial-status');
    };
  }, [socket]);

  const setSerialConnected = useCallback((connected, port) => {
    serialRef.current.connected = connected;
    serialRef.current.portName = port || serialRef.current.portName;

    const newMode = connected ? 'arduino' : 'demo';
    if (modeRef.current !== newMode) {
      modeRef.current = newMode;
      blipsRef.current = [];
      spawnAccumRef.current = 0;
      updateModeDisplay(newMode);
      if (onModeChange) onModeChange(newMode);
    }

    updateSerialDisplay(connected);
  }, []);

  const updateSerialDisplay = useCallback((connected) => {
    setRadarStats((prev) => ({
      ...prev,
      serialInfo: connected ? serialRef.current.portName : '—',
      connStatusText: connected ? 'Arduino: connected' : 'Arduino: disconnected',
      connStatusClass: 'status',
    }));
  }, []);

  const updateModeDisplay = useCallback((newMode) => {
    if (newMode === 'arduino') {
      setRadarStats((prev) => ({
        ...prev,
        mode: 'arduino',
        badgeText: 'Arduino Mode',
        badgeClass: 'mode-badge mode-badge-arduino',
      }));
    } else {
      setRadarStats((prev) => ({
        ...prev,
        mode: 'demo',
        badgeText: 'Demo Mode',
        badgeClass: 'mode-badge mode-badge-demo',
      }));
    }
  }, []);

  // --------------------------------------------------------------------------
  // 4. CANVAS SIZE & CAMERA
  // --------------------------------------------------------------------------
  const resize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = (canvas.width = innerWidth);
    const H = (canvas.height = innerHeight);
    const cx = W / 2;
    const gridR = Math.min(W, H) * (paramsRef.current.radiusPct / 100);
    const cy = H / 2 + gridR / 2;
    sizeRef.current = { W, H, cx, cy };
    camRef.current = { x: 0, y: 0 };
  }, [canvasRef]);

  // --------------------------------------------------------------------------
  // 6. PAN INTERACTION
  // --------------------------------------------------------------------------
  const attachMouseHandlers = useCallback((canvas) => {
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('click', onCanvasClick);

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('click', onCanvasClick);
    };
  }, []);

  const onMouseDown = (e) => {
    if (e.button === 0) {
      dragRef.current.dragging = true;
      dragRef.current.lastMouse = { x: e.clientX, y: e.clientY };
    }
  };

  const onMouseUp = () => {
    dragRef.current.dragging = false;
    dragRef.current.lastMouse = null;
  };

  const onMouseMove = (e) => {
    if (!dragRef.current.dragging || !dragRef.current.lastMouse) return;
    const dx = e.clientX - dragRef.current.lastMouse.x;
    const dy = e.clientY - dragRef.current.lastMouse.y;
    camRef.current.x -= dx;
    camRef.current.y -= dy;
    dragRef.current.lastMouse = { x: e.clientX, y: e.clientY };
  };

  const onContextMenu = (e) => e.preventDefault();

  const onCanvasClick = (e) => {
    const w = screenToWorld(e.clientX, e.clientY, sizeRef.current.cx, sizeRef.current.cy, camRef.current.x, camRef.current.y);
    if (w.y > 0) return;
    blipsRef.current.push(createBlip(w.x, w.y, { source: 'manual' }));
  };

  // --------------------------------------------------------------------------
  // 7. UPDATE — advance sweep, auto-spawn, ping blips
  // --------------------------------------------------------------------------
  function update(dt) {
    const { angleStart, angleEnd, sweepSpeed, spawnRate } = paramsRef.current;
    const currentMode = modeRef.current;

    // Oscillating sweep between angleStart (15°) and angleEnd (165°)
    let { angle, dir } = sweepRef.current;
    angle += sweepSpeed * dt * dir;

    if (dir === 1 && angle >= angleEnd) {
      angle = angleEnd;
      dir = -1;
    } else if (dir === -1 && angle <= angleStart) {
      angle = angleStart;
      dir = 1;
    }
    sweepRef.current = { angle, dir };

    // When synced to servo, use the Arduino's reported angle for pings
    let beamAngle = sweepRef.current.angle;
    let beamDir = dir;
    if (syncedRef.current) {
      beamAngle = servoAngleRef.current;
      beamDir = beamAngle >= prevServoAngleRef.current ? 1 : -1;
      prevServoAngleRef.current = beamAngle;
    }

    // Auto-spawn simulated blips (demo mode only)
    if (currentMode === 'demo' && spawnRate > 0) {
      const { W, H } = sizeRef.current;
      spawnAccumRef.current += spawnRate * dt;
      while (spawnAccumRef.current >= 1) {
        blipsRef.current.push(spawnRandomBlip(W, H, angleStart, angleEnd, paramsRef.current.radiusPct));
        spawnAccumRef.current -= 1;
      }
    }

    // Radar radius in world units (pixels)
    const { W, H } = sizeRef.current;
    const RADIUS = Math.min(W, H) * (paramsRef.current.radiusPct / 100);

    // Update each blip (ping + timers + life decay)
    for (const b of blipsRef.current) {
      updateBlip(b, dt, beamAngle, beamDir);
    }

    // Remove blips whose lifetime has expired
    blipsRef.current = blipsRef.current.filter((b) => b.life > 0);

    // Stat updates
    setRadarStats((prev) => ({
      ...prev,
      blipCount: blipsRef.current.length,
      sweepDeg: Math.round((sweepRef.current.angle * 180) / Math.PI),
    }));
  }

  // --------------------------------------------------------------------------
  // 8. DRAW — semicircle (half-hemisphere) radar
  // --------------------------------------------------------------------------
  function draw() {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;

    const { W, H } = sizeRef.current;

    // Clear screen
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, W, H);

    // CRT scanlines
    drawScanlines(ctx, W, H);

    // World-space radar radius
    const gridR = Math.min(W, H) * (paramsRef.current.radiusPct / 100);

    // Move origin to centre of viewport (camera-aware)
    const { cx, cy } = sizeRef.current;
    const { x: camX, y: camY } = camRef.current;
    ctx.save();
    ctx.translate(cx - camX, cy - camY);

    const { baseHue, beamHue } = paramsRef.current;

    // Grid
    drawGridRings(ctx, gridR, baseHue);
    drawRadialLines(ctx, gridR, baseHue);
    drawOuterRim(ctx, gridR, baseHue);
    drawDiameterLine(ctx, gridR, baseHue);
    drawAngleLabels(ctx, gridR, baseHue);
    drawDistanceLabels(ctx, gridR, baseHue);

    // Blips
    drawBlips(ctx, blipsRef.current, gridR, baseHue, beamHue);

    // Beam (uses servo angle when synced, internal sweep otherwise)
    const beamAngle = syncedRef.current ? servoAngleRef.current : sweepRef.current.angle;
    drawBeam(ctx, gridR, beamAngle, paramsRef.current.beamWidth, beamHue);

    ctx.restore();

    // Vignette overlay
    drawVignette(ctx, W, H, cx, cy);
  }

  // --------------------------------------------------------------------------
  // 9. FPS & ANIMATION LOOP
  // --------------------------------------------------------------------------
  const fpsDisplayRef = useRef(0);

  const loop = useCallback(
    (now) => {
      const { frameCount, accum, lastTime } = fpsRef.current;
      const dt = (now - lastTime) / 1000;
      fpsRef.current.lastTime = now;

      // FPS calc
      const newCount = frameCount + 1;
      const newAccum = accum + dt;
      let displayFps = fpsDisplayRef.current;
      if (newAccum >= 1) {
        displayFps = newCount;
        fpsRef.current.frameCount = 0;
        fpsRef.current.accum = 0;
      } else {
        fpsRef.current.frameCount = newCount;
        fpsRef.current.accum = newAccum;
      }
      fpsDisplayRef.current = displayFps;

      update(dt);
      draw();

      setRadarStats((prev) => ({ ...prev, fps: displayFps }));

      requestAnimationFrame(loop);
    },
    []
  );

  // --------------------------------------------------------------------------
  // 10. INIT — canvas, resize, loop, mouse handlers
  // --------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    ctxRef.current = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    attachMouseHandlers(canvas);

    sweepRef.current.angle = paramsRef.current.angleStart;
    sweepRef.current.dir = 1;

    requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('resize', resize);
    };
  }, [canvasRef, resize, attachMouseHandlers, loop]);

  // --------------------------------------------------------------------------
  // 11. PARAM BINDINGS — called by ControlPanel sliders
  // --------------------------------------------------------------------------
  const setParam = useCallback((id, value, transform = (v) => v) => {
    const v = parseFloat(value);
    paramsRef.current[id] = transform(v);
  }, []);

  const setSerialPort = useCallback((value) => {
    paramsRef.current.serialPort = value.trim() || DEFAULT_SERIAL_PORT;
  }, []);

  // --------------------------------------------------------------------------
  // 12. BUTTON ACTIONS
  // --------------------------------------------------------------------------
  const connectArduino = useCallback(() => {
    const sock = socket.current;
    if (modeRef.current === 'demo') {
      setSerialConnected(true, paramsRef.current.serialPort);
      if (sock) {
        sock.emit('serial-connect', { port: paramsRef.current.serialPort, baud: 9600 });
      }
      setTimeout(() => {
        if (modeRef.current === 'arduino' && !serialRef.current.connected) {
          setSerialConnected(false, paramsRef.current.serialPort);
        }
      }, 10000);
    } else {
      if (sock) {
        sock.emit('serial-connect', { port: paramsRef.current.serialPort, baud: 9600 });
      }
    }
  }, [socket]);

  const switchToDemo = useCallback(() => {
    const sock = socket.current;
    if (sock) {
      sock.emit('serial-disconnect');
    }
    setSerialConnected(false, paramsRef.current.serialPort);
  }, [socket]);

  // --------------------------------------------------------------------------
  // 13. RETURN
  // --------------------------------------------------------------------------
  return {
    radarStats,
    setParam,
    setSerialPort,
    connectArduino,
    switchToDemo,
    resize,
    get sweepSpeed() {
      return paramsRef.current.sweepSpeed;
    },
  };
}
