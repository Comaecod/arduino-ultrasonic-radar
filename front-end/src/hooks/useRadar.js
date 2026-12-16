import {
  useRef,
  useState,
  useEffect,
  useCallback,
} from 'react';

/**
 * useRadar
 * --------
 * Encapsulates ALL radar canvas logic (ported verbatim from js/radar.js).
 *
 * Params:
 *   canvasRef — ref to the <canvas id="c" />
 *   socket    — Socket.IO client instance (from useSocket)
 *
 * Returns:
 *   radarStats — { fps, blipCount, sweepDeg, serialInfo, connStatusText,
 *                  connStatusClass, mode, badgeText, badgeClass }
 *   setParam   — (id, value, transform) => update a user-tunable param
 *   setSerialPort — (value) => update serial port input value
 *   connectArduino — () => optimistic connect + emit serial-connect
 *   switchToDemo — () => disconnect serial + switch to demo mode
 *   clearBlips — () => clear all blips
 */
export function useRadar(canvasRef, socket, syncedToServo = false) {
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
  const sweepRef = useRef({ angle: 0, dir: 1 });
  const spawnAccumRef = useRef(0);

  const serialRef = useRef({ connected: false, portName: 'COM3' });

  const modeRef = useRef('demo');

  // FPS bookkeeping
  const fpsRef = useRef({ frameCount: 0, accum: 0, lastTime: performance.now() });

  // Params (bound to UI sliders)
  const paramsRef = useRef({
    sweepSpeed: 0.4,        // rad/s — matches slider max (400 / 1000)
    angleStart: (15 * Math.PI) / 180,
    angleEnd: (165 * Math.PI) / 180,
    beamWidth: 0.3,
    radiusPct: 45,
    spawnRate: 4,
    maxBlips: 60,
    baseHue: 180,
    beamHue: 120,
    serialPort: 'COM3',
  });

  // Latest angle reported by the Arduino servo (radians). Used when syncedToServo is true.
  const servoAngleRef = useRef(paramsRef.current.angleStart);

  // Previous servo angle — used to detect sweep direction when synced.
  const prevServoAngleRef = useRef(paramsRef.current.angleStart);

  // Keep latest syncedToServo in a ref so the animation loop ([] deps) always reads it fresh.
  const syncedRef = useRef(syncedToServo);
  syncedRef.current = syncedToServo;

  // --------------------------------------------------------------------------
  // 3. SOCKET HANDLERS
  //    `socket` is a ref ({ current: SocketIOClient | null }) from useSocket.
  // --------------------------------------------------------------------------
  useEffect(() => {
    const sock = socket.current;
    if (!sock) return;

    sock.on('radar-data', (data) => {
      if (!data || typeof data.angle !== 'number') return;
      insertSerialBlip(data.angle, data.distance);
      // Store the servo's actual reported angle (degrees -> radians) for sync mode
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
  // 5. WORLD <-> SCREEN TRANSFORM
  // --------------------------------------------------------------------------
  const worldToScreen = (x, y) => {
    const { W, H, cx, cy } = sizeRef.current;
    const { x: camX, y: camY } = camRef.current;
    return { x: (x - camX) + cx, y: (y - camY) + cy };
  };

  const screenToWorld = (sx, sy) => {
    const { cx, cy } = sizeRef.current;
    const { x: camX, y: camY } = camRef.current;
    return { x: (sx - cx) + camX, y: (sy - cy) + camY };
  };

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
    const w = screenToWorld(e.clientX, e.clientY);
    if (w.y > 0) return;
    if (blipsRef.current.length < paramsRef.current.maxBlips) {
      blipsRef.current.push(createBlip(w.x, w.y, { source: 'manual' }));
    }
  };

  const onCanvasRightClick = (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    removeNearest(w.x, w.y);
  };

  // --------------------------------------------------------------------------
  // 7. BLIP HELPERS
  // --------------------------------------------------------------------------
  function worldToAngle(x, y) {
    let a = Math.atan2(-y, x);
    if (a < 0) a += 2 * Math.PI;
    return a;
  }

  function createBlip(x, y, opts = {}) {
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
    };
  }

  function spawnRandomBlip() {
    const { W, H } = sizeRef.current;
    const RADIUS = Math.min(W, H) * (paramsRef.current.radiusPct / 100);
    const r = Math.random() * RADIUS;
    const a =
      paramsRef.current.angleStart +
      Math.random() * (paramsRef.current.angleEnd - paramsRef.current.angleStart);
    const x = Math.cos(a) * r;
    const y = -Math.sin(a) * r;
    if (blipsRef.current.length < paramsRef.current.maxBlips) {
      blipsRef.current.push(createBlip(x, y, { source: 'auto' }));
    }
  }

  function insertSerialBlip(deg, distanceCm) {
    // Ignore zero or invalid distances — they plot at the radar origin (center)
    if (!distanceCm || distanceCm <= 0) return;

    const aDeg = Math.min(Math.max(deg, 0), 180);
    const a = (aDeg * Math.PI) / 180;
    const { W, H } = sizeRef.current;
    const RADIUS = Math.min(W, H) * (paramsRef.current.radiusPct / 100);
    const scale = RADIUS / 40;
    const r = Math.min(distanceCm, 40) * scale;
    const x = Math.cos(a) * r;
    const y = -Math.sin(a) * r;
    if (y > 0 || Math.hypot(x, y) > RADIUS) return;
    const b = createBlip(x, y, { source: 'serial', distance: distanceCm });
    blipsRef.current.push(b);
    while (blipsRef.current.length > paramsRef.current.maxBlips) {
      blipsRef.current.shift();
    }
  }

  function removeNearest(wx, wy) {
    if (blipsRef.current.length === 0) return;
    let nearest = null;
    let dmin = Infinity;
    for (const b of blipsRef.current) {
      const d = Math.hypot(b.x - wx, b.y - wy);
      if (d < dmin) {
        dmin = d;
        nearest = b;
      }
    }
    const idx = blipsRef.current.indexOf(nearest);
    if (idx > -1) blipsRef.current.splice(idx, 1);
  }

  // --------------------------------------------------------------------------
  // 8. UPDATE — advance sweep, auto-spawn, ping blips
  // --------------------------------------------------------------------------
  function update(dt) {
    const { angleStart, angleEnd, sweepSpeed, spawnRate, maxBlips, mode } =
      paramsRef.current;
    // NOTE: mode is not in paramsRef; use modeRef.current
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

    // When synced to servo, use the Arduino's reported angle for pings instead
    // of the internal sweep angle, so blips glow when the physical beam passes them.
    let beamAngle = sweepRef.current.angle;
    let beamDir = dir;
    if (syncedRef.current) {
      beamAngle = servoAngleRef.current;
      beamDir = beamAngle >= prevServoAngleRef.current ? 1 : -1;
      prevServoAngleRef.current = beamAngle;
    }

    // Auto-spawn simulated blips (demo mode only)
    if (currentMode === 'demo' && spawnRate > 0) {
      spawnAccumRef.current += spawnRate * dt;
      while (spawnAccumRef.current >= 1 && blipsRef.current.length < maxBlips) {
        spawnRandomBlip();
        spawnAccumRef.current -= 1;
      }
    }

    // Radar radius in world units (pixels)
    const { W, H } = sizeRef.current;
    const RADIUS = Math.min(W, H) * (paramsRef.current.radiusPct / 100);

    for (const b of blipsRef.current) {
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
      if (b.activeTimer > 0) {
        b.activeTimer -= dt;
        if (b.activeTimer < 0) b.activeTimer = 0;
      }
    }

    // Stat updates
    setRadarStats((prev) => ({
      ...prev,
      blipCount: blipsRef.current.length,
      sweepDeg: Math.round((angle * 180) / Math.PI),
    }));
  }

  // --------------------------------------------------------------------------
  // 9. DRAW — semicircle (half-hemisphere) radar
  // --------------------------------------------------------------------------
  function draw() {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;

    const { W, H } = sizeRef.current;

    // Clear screen
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, W, H);

    // CRT scanlines (subtle)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1;
    for (let y = 0; y < H; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // World-space radar radius
    const gridR = Math.min(W, H) * (paramsRef.current.radiusPct / 100);

    // Move origin to centre of viewport (camera-aware)
    const { cx, cy } = sizeRef.current;
    const { x: camX, y: camY } = camRef.current;
    ctx.save();
    ctx.translate(cx - camX, cy - camY);

    const gridColor = `hsla(${paramsRef.current.baseHue}, 100%, 50%, 0.15)`;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;

    // Concentric semicircular grid rings (upper half only)
    const ringStart = Math.PI;
    const ringEnd = 0;

    for (let frac = 0.25; frac <= 1; frac += 0.25) {
      ctx.beginPath();
      ctx.arc(0, 0, gridR * frac, ringStart, ringEnd, false);
      ctx.stroke();
    }

    // Radial reference lines every 30° within the semicircle
    for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 6) {
      const sx = Math.sin(a) * gridR;
      const sy = -Math.cos(a) * gridR;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }

    // Outer rim (semicircle arc)
    ctx.beginPath();
    ctx.arc(0, 0, gridR, ringStart, ringEnd, false);
    ctx.strokeStyle = `hsla(${paramsRef.current.baseHue}, 100%, 70%, 0.35)`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Horizontal diameter line (the base of the semicircle)
    ctx.beginPath();
    ctx.moveTo(-gridR, 0);
    ctx.lineTo(gridR, 0);
    ctx.strokeStyle = `hsla(${paramsRef.current.baseHue}, 100%, 60%, 0.25)`;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Angle labels on radial lines (degrees)
    ctx.fillStyle = `hsla(${paramsRef.current.baseHue}, 100%, 70%, 0.5)`;
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const { angleStart, angleEnd } = paramsRef.current;
    for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 6) {
      const sweepDeg = Math.round(((Math.PI / 2 - a) * 180) / Math.PI);
      if (sweepDeg < 15 || sweepDeg > 165) continue;

      const labelR = gridR * 1.12;
      const lx = Math.sin(a) * labelR;
      const ly = -Math.cos(a) * labelR;
      ctx.fillText(sweepDeg + '°', lx, ly);
    }

    // Distance labels on diameter line (cm)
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

    ctx.fillStyle = `hsla(${paramsRef.current.baseHue}, 100%, 70%, 0.5)`;
    ctx.font = '12px monospace';
    ctx.textBaseline = 'middle';

    distLabels.forEach(({ x, d, align }) => {
      ctx.textAlign = align;
      ctx.fillText(d + 'cm', x, labelY);
    });

    // Draw blips
    const { baseHue, beamHue } = paramsRef.current;
    for (const b of blipsRef.current) {
      if (b.y > 0 || Math.hypot(b.x, b.y) > gridR) continue;

      const active = b.activeTimer > 0;
      const baseSize = active ? 6 : 3;
      const pulse = active ? 1 + 0.5 * Math.sin(b.activeTimer * 30) : 1;
      const size = baseSize * pulse;
      const alpha = active ? 1.0 : 0.45;
      const hue = (baseHue + (active ? 60 : 0)) % 360;
      const sat = active ? 100 : 70;
      const light = active ? 80 : 50;
      const color = `hsla(${hue},${sat}%,${light}%,${alpha})`;
      const glow = 20 * (active ? 1.5 : 0.5);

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

    // Draw sweep sector / beam (wedge around sweepAngle)
    const beamAngle = syncedRef.current ? servoAngleRef.current : sweepRef.current.angle;
    const halfW = paramsRef.current.beamWidth / 2;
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

    ctx.restore();

    // Vignette overlay
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(W, H) * 0.25,
      cx,
      cy,
      Math.max(W, H) * 0.9
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // --------------------------------------------------------------------------
  // 10. FPS & ANIMATION LOOP
  // --------------------------------------------------------------------------
  // Ref for the FPS value displayed on screen (avoids recreating the loop
  // every second when radarStats.fps changes).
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
  // 11. INIT — canvas, resize, loop, mouse handlers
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
      // Mouse handlers are cleaned up by attachMouseHandlers return
    };
  }, [canvasRef, resize, attachMouseHandlers, loop]);

  // --------------------------------------------------------------------------
  // 12. PARAM BINDINGS — called by ControlPanel sliders
  // --------------------------------------------------------------------------
  const setParam = useCallback((id, value, transform = (v) => v) => {
    const v = parseFloat(value);
    paramsRef.current[id] = transform(v);
  }, []);

  const setSerialPort = useCallback((value) => {
    paramsRef.current.serialPort = value.trim() || 'COM3';
  }, []);

  // --------------------------------------------------------------------------
  // 13. BUTTON ACTIONS
  // --------------------------------------------------------------------------
  const connectArduino = useCallback(() => {
    const sock = socket.current;
    if (modeRef.current === 'demo') {
      // Switch to Arduino mode immediately (optimistic UI)
      setSerialConnected(true, paramsRef.current.serialPort);
      if (sock) {
        sock.emit('serial-connect', {
          port: paramsRef.current.serialPort,
          baud: 9600,
        });
      }
      // Safety timeout: if server doesn't respond at all in 10s, revert to demo
      setTimeout(() => {
        if (modeRef.current === 'arduino' && !serialRef.current.connected) {
          setSerialConnected(false, paramsRef.current.serialPort);
        }
      }, 10000);
    } else {
      // Already in Arduino mode — clicking connect reconnects
      if (sock) {
        sock.emit('serial-connect', {
          port: paramsRef.current.serialPort,
          baud: 9600,
        });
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

  const clearBlips = useCallback(() => {
    blipsRef.current = [];
    spawnAccumRef.current = 0;
  }, []);

  // --------------------------------------------------------------------------
  // 14. RETURN
  // --------------------------------------------------------------------------
  return {
    radarStats,
    setParam,
    setSerialPort,
    connectArduino,
    switchToDemo,
    clearBlips,
    resize,
  };
}
