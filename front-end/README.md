# Frontend — React + Vite Radar UI

This folder contains the React + Vite frontend for the Arduino Ultrasonic Radar project.

## What it does

Renders a neon semicircle (half-hemisphere) radar with live blips, a sweeping beam, grids, and tunable controls. Connects to the Node.js backend (`http://localhost:3000`) via Socket.IO to receive live radar readings from the Arduino.

## Folder structure

```
front-end/
├── .env                 # environment variables (VITE_API_URL, VITE_WS_URL)
├── index.html           # Vite entry HTML
├── vite.config.js       # Vite configuration (dev server on port 5173)
├── package.json         # Project metadata + dependencies (react, react-dom, socket.io-client)
└── src/
    ├── main.jsx         # React entry point
    ├── App.jsx          # Orchestrator: wires socket + radar + panels
    ├── index.css        # All radar styles (neon semicircle theme)
    ├── components/
    │   ├── ControlPanel.jsx   # Left control panel (sliders, buttons, collapse toggle on project name)
    │   ├── StatsPanel.jsx       # Right stats panel (FPS, blips, sweep, port)
    │   └── Footer.jsx           # Footer text at bottom of page
    ├── hooks/
    │   ├── useSocket.js           # Socket.IO connection to the backend (port 3000)
    │   └── useRadar.js            # Radar canvas logic: sweep, blips, ping timers, draw loop
    └── util/
        ├── constants.js           # Radar constants & defaults (angles, speeds, hues, TTL)
        ├── math.js                # Pure math: angle conversion, coordinate transforms, clamping
        ├── blip.js                # Blip lifecycle: create, update, spawn, insert serial
        └── render.js              # Canvas drawing: grid, rings, beam, blips, vignette, labels
└── README.md              # this file
```

## Code organization

The frontend follows a clean separation of concerns:

* **`components/`** — React UI components (ControlPanel, StatsPanel, Footer). Pure presentational logic.
* **`hooks/`** — Custom React hooks encapsulating side effects (Socket.IO connection, radar animation loop).
* **`util/`** — Pure, testable JavaScript functions with no React dependencies:
  * `constants.js` — all magic numbers and defaults
  * `math.js` — angle conversion, coordinate transforms, clamping
  * `blip.js` — blip lifecycle: create, update, spawn, insert serial
  * `render.js` — all canvas drawing operations
* **`App.jsx`** — root orchestrator that wires hooks and components together.

## Running the frontend

```bash
cd front-end
npm install
npm run dev
```

The Vite dev server starts on **http://localhost:5173** (default Vite port).

Open **http://localhost:5173** in your browser.

> The frontend connects to the backend at `http://localhost:3000` for Socket.IO. Make sure the backend is running first (see `back-end/README.md`).  
> Edit `front-end/.env` to change the backend URL.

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

## Demo mode

If you don't have an Arduino handy, the UI works in **demo mode**: it auto-spawns simulated blips so you can see the sweep, grid, and glow in action.

## Building for production

```bash
cd front-end
npm run build
```

Output goes to `front-end/dist/`. The backend (`back-end/server.js`) serves this directory as static files.

## License

MIT
