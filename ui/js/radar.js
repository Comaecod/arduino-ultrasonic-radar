/*
 * ============================================================================
 *  NEON RADAR UI — APP LOGIC  (js/radar.js)
 * ============================================================================
 *
 * Semicircle (half-hemisphere) radar UI driven by live serial data from an
 * Arduino (HC-SR04 + servo) via the Node.js / Socket.IO server.
 *
 * Design notes (semicircle / half-hemisphere):
 *   - The radar origin is at the bottom centre of the canvas.
 *   - The sweep spans the upper half-plane (angles 0..PI), forming a
 *     semicircle arc over the top half of the screen.
 *   - Grid rings, radial lines, and the outer rim are drawn only over the
 *     semicircular arc, plus a horizontal diameter line at the base.
 *
 * Controls map to the <input> elements in index.html:
 *   sweep speed, beam width, radar radius, auto-spawn rate, max blips,
 *   base hue, beam hue, and serial port.
 *
 * Serial data format from Arduino:  angle,distance.
 *   angle   : servo angle in degrees (15 … 165)
 *   distance: measured distance in centimetres
 *
 * ============================================================================
 */

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. DOM ELEMENTS
  // --------------------------------------------------------------------------
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  // Stat displays
  const elFps = document.getElementById('fps');
  const elBlipCount = document.getElementById('blipCount');
  const elSweepDeg = document.getElementById('sweepDeg');
  const elSerialInfo = document.getElementById('serialInfo');
  const elConnStatus = document.getElementById('connStatus');

  // --------------------------------------------------------------------------
  // 2. USER-TUNABLE PARAMETERS (bound to UI sliders below)
  // --------------------------------------------------------------------------
  const params = {
    sweepSpeed: 0.9,        // rad/s (default ~ 90/1000)
    angleStart: (15 * Math.PI) / 180,   // 15°  — Arduino servo lower limit (left end in PDE terms)
    angleEnd: (165 * Math.PI) / 180,    // 165° — Arduino servo upper limit (right end in PDE terms)
    beamWidth: 0.3,         // rad  (~18°)
    radiusPct: 45,          // % of min(W,H)
    spawnRate: 4,           // blips / second
    maxBlips: 60,
    baseHue: 180,           // cyan-ish grid / blip hue
    beamHue: 120,           // green-ish sweep beam
    serialPort: 'COM3',
  };

  // --------------------------------------------------------------------------
  // 3. CANVAS SIZE & CAMERA (world <-> screen transform)
  // --------------------------------------------------------------------------
  let W, H, cx, cy;

  const resize = () => {
    W = canvas.width = innerWidth;
    H = canvas.height = innerHeight;
    // Radar origin: horizontally centred, vertically offset so the
    // semicircle's bounding box (arc top to diameter line) is centred
    // in the viewport.
    cx = W / 2;
    const gridR = Math.min(W, H) * (params.radiusPct / 100);
    cy = H / 2 + gridR / 2;
  };
  resize();
  window.addEventListener('resize', resize);

  // Camera: pan offset in world units. (0,0) = radar origin (offset below viewport centre).
  let cam = { x: 0, y: 0 };

  const worldToScreen = (x, y) => ({
    x: (x - cam.x) + cx,
    y: (y - cam.y) + cy,
  });

  const screenToWorld = (sx, sy) => ({
    x: (sx - cx) + cam.x,
    y: (sy - cy) + cam.y,
  });

  // Pan interaction (left-drag pans; right-click removes nearest blip)
  let dragging = false;
  let lastMouse = null;

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      dragging = true;
      lastMouse = { x: e.clientX, y: e.clientY };
    }
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
    lastMouse = null;
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging || !lastMouse) return;
    const dx = e.clientX - lastMouse.x;
    const dy = e.clientY - lastMouse.y;
    cam.x -= dx;
    cam.y -= dy;
    lastMouse = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // --------------------------------------------------------------------------
  // 4. STATE
  // --------------------------------------------------------------------------
  let blips = [];        // detected blips { x, y, angle, distance, activeTimer, nextPing, source }
  let sweepAngle = params.angleStart; // radians, 0 = right, PI/2 = up, PI = left (PDE convention)
  let sweepDir = 1;       // +1 sweeping toward angleEnd, -1 returning toward angleStart
  let autoSpawnAccum = 0;

  let serialConnected = false;
  let serialPortName = 'COM3';

  // Mode state: 'demo' | 'arduino'
  let mode = 'demo';

  // FPS bookkeeping
  let frameCount = 0;
  let fpsAccum = 0;
  let lastTime = performance.now();

  // --------------------------------------------------------------------------
  // 5. SOCKET.IO — connect to the Node server
  // --------------------------------------------------------------------------
  const socket = io();

  socket.on('connect', () => {
    console.log('[Socket] Connected to server');
  });

  socket.on('disconnect', () => {
    console.log('[Socket] Disconnected from server');
    setSerialStatus(false);
  });

  // Live radar reading from Arduino: { angle, distance, timestamp }
  // angle is in degrees (15..165 from the Arduino sketch), distance in cm.
  socket.on('radar-data', (data) => {
    if (!data || typeof data.angle !== 'number') return;
    insertSerialBlip(data.angle, data.distance);
  });

  socket.on('serial-status', (status) => {
    serialConnected = !!status.connected;
    serialPortName = status.port || serialPortName;
    setSerialStatus(serialConnected);
    elSerialInfo.textContent = serialConnected ? serialPortName : '—';
  });

  function setSerialStatus(connected) {
    serialConnected = connected;
    if (elConnStatus) {
      elConnStatus.textContent = connected ? 'Arduino: connected' : 'Arduino: disconnected';
      elConnStatus.className = 'status';
    }
    elSerialInfo.textContent = connected ? serialPortName : '—';
    setMode(connected ? 'arduino' : 'demo');
  }

  function setMode(newMode) {
    if (mode === newMode) return;
    mode = newMode;

    // Clear all blips when switching modes (demo <-> arduino)
    blips = [];
    autoSpawnAccum = 0;

    const panel = document.getElementById('ui');
    const badge = document.getElementById('modeBadge');
    const btnConnect = document.getElementById('connect');
    const btnSwitch = document.getElementById('switchToDemo');

    if (mode === 'arduino') {
      panel.classList.remove('mode-demo');
      panel.classList.add('mode-arduino');
      badge.textContent = 'Arduino Mode';
      badge.className = 'mode-badge mode-badge-arduino';
      if (btnConnect) {
        btnConnect.classList.add('hidden');
        btnConnect.textContent = 'Connected Arduino';
      }
      if (btnSwitch) btnSwitch.classList.remove('hidden');
    } else {
      panel.classList.remove('mode-arduino');
      panel.classList.add('mode-demo');
      badge.textContent = 'Demo Mode';
      badge.className = 'mode-badge mode-badge-demo';
      if (btnConnect) {
        btnConnect.classList.remove('hidden');
        btnConnect.disabled = false;
        btnConnect.textContent = 'Connect to Arduino';
      }
      if (btnSwitch) btnSwitch.classList.add('hidden');
    }
  }

  // --------------------------------------------------------------------------
  // 6. UI BINDINGS — read sliders into `params`
  // --------------------------------------------------------------------------
  const bind = (id, target, prop, transform = (v) => v) => {
    const el = document.getElementById(id);
    const valEl = document.getElementById('v-' + id);
    if (!el || !valEl) return;
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      target[prop] = transform(v);
      valEl.textContent = el.value;
    });
    // Initialise display
    valEl.textContent = el.value;
  };

  bind('sweep', params, 'sweepSpeed', (v) => v / 1000);
  bind('beamW', params, 'beamWidth', (v) => (v * Math.PI) / 180); // degrees -> radians
  bind('radius', params, 'radiusPct', (v) => v);
  bind('spawn', params, 'spawnRate', (v) => v);
  bind('maxBlips', params, 'maxBlips', (v) => v);
  bind('colorH', params, 'baseHue', (v) => v);
  bind('beamHue', params, 'beamHue', (v) => v);

  const elSerialPort = document.getElementById('serialPort');
  if (elSerialPort) {
    elSerialPort.value = params.serialPort;
    elSerialPort.addEventListener('change', () => {
      params.serialPort = elSerialPort.value.trim() || 'COM3';
    });
  }

  // --------------------------------------------------------------------------
  // 7. BUTTON ACTIONS
  // --------------------------------------------------------------------------

  const btnConnect = document.getElementById('connect');
  if (btnConnect) {
    btnConnect.onclick = () => {
      if (mode === 'demo') {
        // Switch to Arduino mode immediately (optimistic UI)
        setMode('arduino');
        socket.emit('serial-connect', { port: params.serialPort, baud: 9600 });
        btnConnect.textContent = 'Connecting…';
        btnConnect.disabled = true;
        // Safety timeout: if server doesn't respond at all in 10s, revert to demo
        setTimeout(() => {
          if (mode === 'arduino' && !serialConnected) {
            setMode('demo');
            btnConnect.textContent = 'Connect to Arduino';
          }
        }, 10000);
      } else {
        // Already in Arduino mode — clicking connect reconnects
        socket.emit('serial-connect', { port: params.serialPort, baud: 9600 });
      }
    };
  }

  const btnSwitchDemo = document.getElementById('switchToDemo');
  if (btnSwitchDemo) {
    btnSwitchDemo.onclick = () => {
      // Disconnect serial port on the server first
      socket.emit('serial-disconnect');
      setMode('demo');
      serialConnected = false;
      if (elConnStatus) {
        elConnStatus.textContent = 'Arduino: disconnected';
        elConnStatus.className = 'status';
      }
      elSerialInfo.textContent = '—';
    };
  }

  const btnClear = document.getElementById('clear');
  if (btnClear) {
    btnClear.onclick = () => {
      blips = [];
      autoSpawnAccum = 0;
    };
  }

  // --------------------------------------------------------------------------
  // 8. BLIP HELPERS
  // --------------------------------------------------------------------------

  // Convert a world (x,y) point into a radar polar angle.
  // Convention (matches PDE/Processing): 0 = right, PI/2 = up, PI = left.
  // World coords: y negative = up, x positive = right.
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
      source: opts.source || 'manual',   // 'manual' | 'serial' | 'auto'
      activeTimer: 0,                    // seconds the blip stays bright after a ping
      pingedForward: false,              // has the forward sweep passed this blip?
      pingedBackward: false,             // has the backward sweep passed this blip?
    };
  }

  // schedulePing is no longer used — oscillation pinging is handled in update()
  function schedulePing(b) {
    // kept for reference; no longer called
  }

  function spawnRandomBlip() {
    const RADIUS = Math.min(W, H) * (params.radiusPct / 100);
    const r = Math.random() * RADIUS;
    // Restrict angle to the sweep range (15° to 165°, upper semicircle)
    const a = params.angleStart + Math.random() * (params.angleEnd - params.angleStart);
    const x = Math.cos(a) * r;
    const y = -Math.sin(a) * r;
    if (blips.length < params.maxBlips) {
      blips.push(createBlip(x, y, { source: 'auto' }));
    }
  }

  // Insert a blip from live serial data. The Arduino angle is 0..180 degrees
  // where 0 = right, 90 = straight up, 180 = left (upper semicircle sweep).
  // Our JS convention matches: 0 = right, PI/2 = up, PI = left.
  function insertSerialBlip(deg, distanceCm) {
    // Clamp to the servo range
    const aDeg = Math.min(Math.max(deg, 0), 180);
    // Convert Arduino angle to JS convention: same convention, direct conversion
    const a = (aDeg * Math.PI) / 180;
    const RADIUS = Math.min(W, H) * (params.radiusPct / 100);
    // Scale cm -> pixels roughly (40 cm max maps to full radius)
    const scale = RADIUS / 40;
    const r = Math.min(distanceCm, 40) * scale;
    const x = Math.sin(a) * r;
    const y = -Math.cos(a) * r;
    // Only keep blips within the upper semicircle
    if (y > 0 || Math.hypot(x, y) > RADIUS) return;
    const b = createBlip(x, y, { source: 'serial', distance: distanceCm });
    schedulePing(b);
    blips.push(b);
    // Trim old serial blips if we exceed max
    while (blips.length > params.maxBlips) blips.shift();
  }

  // Remove the blip nearest to a world point (right-click)
  function removeNearest(wx, wy) {
    if (blips.length === 0) return;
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
  }

  // Click to add a manual blip
  canvas.addEventListener('click', (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    // Only allow blips in the upper half (semicircle area)
    if (w.y > 0) return;
    if (blips.length < params.maxBlips) {
      blips.push(createBlip(w.x, w.y, { source: 'manual' }));
    }
  });

  canvas.addEventListener('contextmenu', (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    removeNearest(w.x, w.y);
  });

  // --------------------------------------------------------------------------
  // 9. UPDATE — advance sweep, auto-spawn, ping blips
  // --------------------------------------------------------------------------
  function update(dt) {
    // Oscillating sweep between angleStart (15°) and angleEnd (165°)
    sweepAngle += params.sweepSpeed * dt * sweepDir;

    if (sweepDir === 1 && sweepAngle >= params.angleEnd) {
      sweepAngle = params.angleEnd;
      sweepDir = -1; // reached 165°, come back
    } else if (sweepDir === -1 && sweepAngle <= params.angleStart) {
      sweepAngle = params.angleStart;
      sweepDir = 1;  // reached 15°, go out again
    }

    // Auto-spawn simulated blips (demo mode only)
    if (mode === 'demo' && params.spawnRate > 0) {
      autoSpawnAccum += params.spawnRate * dt;
      while (autoSpawnAccum >= 1 && blips.length < params.maxBlips) {
        spawnRandomBlip();
        autoSpawnAccum -= 1;
      }
    }

    // Radar radius in world units (pixels) — used for seeding pings
    const RADIUS = Math.min(W, H) * (params.radiusPct / 100);

    for (const b of blips) {
      // Ping when the sweep reaches this blip's angle
      // For oscillation, check if sweep has passed the blip angle in current direction
      if (sweepDir === 1) {
        // Sweeping forward: ping when sweepAngle passes b.angle
        if (!b.pingedForward && sweepAngle >= b.angle) {
          b.activeTimer = 0.5;
          b.pingedForward = true;
        }
        // Reset flag when sweep returns past the blip on the way back
        if (b.pingedForward && sweepAngle < b.angle) {
          b.pingedForward = false;
        }
      } else {
        // Sweeping backward: ping when sweepAngle goes below b.angle
        if (!b.pingedBackward && sweepAngle <= b.angle) {
          b.activeTimer = 0.5;
          b.pingedBackward = true;
        }
        // Reset flag when sweep goes forward past the blip again
        if (b.pingedBackward && sweepAngle > b.angle) {
          b.pingedBackward = false;
        }
      }
      // Decay the active timer
      if (b.activeTimer > 0) {
        b.activeTimer -= dt;
        if (b.activeTimer < 0) b.activeTimer = 0;
      }
    }

    // Stat updates
    elBlipCount.textContent = blips.length;
    const deg = (sweepAngle * 180) / Math.PI;
    elSweepDeg.textContent = Math.round(deg).toString();
  }

  // --------------------------------------------------------------------------
  // 10. DRAW — semicircle (half-hemisphere) radar
  // --------------------------------------------------------------------------
  function draw() {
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
    const gridR = Math.min(W, H) * (params.radiusPct / 100);

    // Move origin to centre of viewport (camera-aware)
    ctx.save();
    ctx.translate(cx - cam.x, cy - cam.y);

    const gridColor = `hsla(${params.baseHue}, 100%, 50%, 0.15)`;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;

    // ---- Concentric semicircular grid rings (upper half only) ----
    // Canvas: 0=right, PI/2=down, PI=left, 3PI/2=up.
    // Clockwise from PI (left) through 3PI/2 (up) to 0 (right) => upper semicircle.
    const ringStart = Math.PI;
    const ringEnd = 0;

    for (let frac = 0.25; frac <= 1; frac += 0.25) {
      ctx.beginPath();
      ctx.arc(0, 0, gridR * frac, ringStart, ringEnd, false); // clockwise => upper half
      ctx.stroke();
    }

    // ---- Radial reference lines every 30° within the semicircle ----
    // Radar convention: 0=up, PI/2=right, PI=down, 3PI/2=left.
    // -PI/2 (left) -> 0 (up) -> PI/2 (right) => upper semicircle.
    for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 6) {
      const sx = Math.sin(a) * gridR;
      const sy = -Math.cos(a) * gridR;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }

    // ---- Outer rim (semicircle arc) ----
    ctx.beginPath();
    ctx.arc(0, 0, gridR, ringStart, ringEnd, false); // clockwise => upper half
    ctx.strokeStyle = `hsla(${params.baseHue}, 100%, 70%, 0.35)`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // ---- Horizontal diameter line (the base of the semicircle) ----
    ctx.beginPath();
    ctx.moveTo(-gridR, 0);
    ctx.lineTo(gridR, 0);
    ctx.strokeStyle = `hsla(${params.baseHue}, 100%, 60%, 0.25)`;
    ctx.lineWidth = 1;
    ctx.stroke();

    // ---- Angle labels on radial lines (degrees) ----
    ctx.fillStyle = `hsla(${params.baseHue}, 100%, 70%, 0.5)`;
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 6) {
      const sweepDeg = Math.round(((Math.PI / 2 - a) * 180) / Math.PI);
      // Only label angles within the sweep range (15° to 165°)
      if (sweepDeg < 15 || sweepDeg > 165) continue;

      const labelR = gridR * 1.12;
      const lx = Math.sin(a) * labelR;
      const ly = -Math.cos(a) * labelR;
      ctx.fillText(sweepDeg + '°', lx, ly);
    }

    // ---- Distance labels on diameter line (cm) ----
    // From left to right: 40-30-20-10-0-10-20-30-40 cm
    const labelY = -12; // slightly above the diameter line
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

    ctx.fillStyle = `hsla(${params.baseHue}, 100%, 70%, 0.5)`;
    ctx.font = '12px monospace';
    ctx.textBaseline = 'middle';

    distLabels.forEach(({ x, d, align }) => {
      ctx.textAlign = align;
      ctx.fillText(d + 'cm', x, labelY);
    });

    // ---- Draw blips ----
    for (const b of blips) {
      // Only draw blips within the upper semicircle (y <= 0, within radar radius)
      if (b.y > 0 || Math.hypot(b.x, b.y) > gridR) continue;

      const active = b.activeTimer > 0;
      const baseSize = active ? 6 : 3;
      const pulse = active ? 1 + 0.5 * Math.sin(b.activeTimer * 30) : 1;
      const size = baseSize * pulse;
      const alpha = active ? 1.0 : 0.45;
      const hue = (params.baseHue + (active ? 60 : 0)) % 360;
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
        const ringAge = 0.5 - b.activeTimer; // 0 -> 0.5
        const ringRadius = size + ringAge * 20;
        const ringAlpha = 1 - ringAge / 0.5;
        ctx.strokeStyle = `hsla(${hue},100%,70%,${ringAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // ---- Draw sweep sector / beam (wedge around sweepAngle) ----
    // Convention: 0 = right, PI/2 = up, PI = left (matches PDE/Processing).
    const halfW = params.beamWidth / 2;
    const start = sweepAngle - halfW;
    const end = sweepAngle + halfW;

    // Convert our convention to canvas arc convention (canvas: 0=right, PI/2=down).
    // canvasAngle = -ourAngle, and we draw clockwise from -end to -start.
    const arcStart = -end;
    const arcEnd = -start;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, gridR, arcStart, arcEnd, false);
    ctx.closePath();

    // Beam fill
    ctx.fillStyle = `hsla(${params.beamHue},100%,50%,0.07)`;
    ctx.fill();

    // Beam edge
    ctx.strokeStyle = `hsla(${params.beamHue},100%,70%,0.35)`;
    ctx.lineWidth = 1;
    ctx.shadowBlur = 20 * 0.6;
    ctx.shadowColor = `hsl(${params.beamHue},100%,50%)`;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // ---- Leading sweep line (more prominent) ----
    const leadX = Math.cos(sweepAngle) * gridR;
    const leadY = -Math.sin(sweepAngle) * gridR;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(leadX, leadY);
    ctx.strokeStyle = `hsl(${params.beamHue},100%,85%)`;
    ctx.lineWidth = 3;
    ctx.shadowBlur = 20 * 1.2;
    ctx.shadowColor = `hsl(${params.beamHue},100%,60%)`;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // ---- Hub at centre ----
    ctx.fillStyle = `hsl(${params.beamHue},100%,70%)`;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // ---- Vignette overlay ----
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
  // 11. FPS & ANIMATION LOOP
  // --------------------------------------------------------------------------
  function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    // FPS calc
    frameCount++;
    fpsAccum += dt;
    if (fpsAccum >= 1) {
      elFps.textContent = frameCount;
      frameCount = 0;
      fpsAccum = 0;
    }

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

})();
