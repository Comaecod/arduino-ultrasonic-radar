# Arduino Ultrasonic Radar — Full Project

A complete ultrasonic radar system:

* **Arduino** (HC-SR04 + servo) sweeps and streams `angle,distance.` over serial.
* **Node.js backend** reads the serial port and broadcasts readings via Socket.IO.
* **React + Vite frontend** renders a neon semicircle (half-hemisphere) radar with live blips, a sweeping beam, grids, and tunable controls.

> **Note:** The original `server/` and `ui/` folders have been replaced by `back-end/` and `front-end/`. The old reference files (`only-ref/`) have been removed.

---

## Folder structure

```
radar/
├── arduino/                 # Arduino sketch (upload to the board)
│   ├── arduino.ino
│   └── README.md            # hardware wiring & upload instructions
├── back-end/                # Node.js backend (port 3000)
│   ├── .env                 # environment variables (RADAR_PORT, RADAR_BAUD, HTTP_PORT)
│   ├── backend.js           # entry point
│   ├── config.js            # env vars & defaults (loads .env via dotenv)
│   ├── server.js            # Express + Socket.IO + static file serving
│   ├── serial.js            # SerialPort open / read / close
│   ├── socketHandlers.js    # Socket.IO client connections & control events
│   ├── package.json
│   └── README.md            # backend setup & run commands
├── front-end/               # React + Vite frontend (port 5173)
│   ├── .env                 # environment variables (VITE_API_URL, VITE_WS_URL)
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── main.jsx         # React entry point
│       ├── App.jsx          # orchestrator: socket + radar + panels
│       ├── index.css        # all radar styles
│       ├── components/
│       │   ├── ControlPanel.jsx   # left control panel (sliders, buttons, collapse)
│       │   ├── StatsPanel.jsx     # right stats panel (FPS, blips, sweep, port)
│       │   └── Footer.jsx
│       ├── hooks/
│       │   ├── useSocket.js       # Socket.IO connection to backend
│       │   └── useRadar.js        # radar canvas logic (sweep, blips, draw loop)
│       └── util/
│           ├── constants.js       # radar constants & defaults
│           ├── math.js            # angle conversion, coordinate transforms, clamping
│           ├── blip.js            # blip lifecycle (create, update, spawn, insert)
│           └── render.js          # canvas drawing (grid, rings, beam, blips, vignette, labels)
│   └── README.md            # frontend setup & run commands
├── .gitignore
├── package-lock.json
├── README.md                # this file
└── README.pdf
```

---

## How it works (one line each)

| Part | What it does |
|------|-------------|
| **Arduino** | Sweeps a servo + HC-SR04 ultrasonic sensor (15°–165°), prints `angle,distance.` over serial at 9600 baud. |
| **Backend** | Opens the serial port, parses the stream, serves the built frontend, and broadcasts `{ angle, distance, timestamp }` over Socket.IO as `radar-data`. |
| **Frontend** | React + Vite app that connects to the backend via Socket.IO, draws the semicircle radar on a `<canvas>`, and plots live blips from the serial data. |

---

## Running the project (two terminals)

You need **two servers running at the same time**:

### Terminal 1 — Backend (Node.js, port 3000)

```bash
cd back-end
npm install   # installs dotenv + other deps
node backend.js
# or: npm start
```

The backend listens on `http://localhost:3000` and tries to open serial port `COM3` at 9600 baud by default.  
Edit `back-end/.env` to change the serial port, baud rate, or HTTP port.

### Terminal 2 — Frontend (React + Vite, port 5173)

```bash
cd front-end
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser.

The frontend connects to the backend at `http://localhost:3000` for Socket.IO.  
Edit `front-end/.env` to change the backend URL.

---

## Controls (all in the UI)

| Control | What it does |
|---------|-------------|
| Sweep speed | How fast the beam rotates |
| Beam width (°) | Angular width of the sweeping wedge |
| Radar radius (%) | Size of the radar as % of the smaller screen dimension |
| Auto-spawn rate | Simulated blips per second (demo mode) |
| Base hue | Grid / inactive blip colour (HSL hue) |
| Beam hue | Sweep beam / active blip colour |
| Sound on/off | Toggle blip audio feedback on/off |

**Interactions:**
* Left-drag to pan the view.
* Click the project name (`DRISHTI (दृष्टि)`) to collapse/expand the left panel.
* Click `Connect to Arduino` / `Switch to Demo Mode` to toggle between serial and simulated data.
* Click `Sync Servo Beam` (Arduino mode only) to make the UI beam track the physical servo angle.
* Click `Sound: On / Sound: Off` to toggle blip audio feedback.

**Blip lifetime:** Blips auto-expire after 3 seconds (TTL). They glow when the sweep beam passes over them, then fade out and disappear — no manual clear needed.

**Blip audio:** Each blip produces a tone whose pitch maps to distance — closer objects produce sharper (higher-pitched) tones, further objects produce blunter (lower-pitched) tones. Volume and frequency ranges can be tuned in `front-end/src/util/audio.js`.

---

## Demo mode

If you don't have an Arduino handy, the UI works in **demo mode**: it auto-spawns simulated blips so you can see the sweep, grid, and glow in action.

---

## Hardware wiring (Arduino)

See `arduino/README.md` for pinout and upload instructions.

---

## License

MIT
