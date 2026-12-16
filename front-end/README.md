# Frontend — React + Vite Radar UI

This folder contains the React + Vite frontend for the Arduino Ultrasonic Radar project.

## What it does

Renders a neon semicircle (half-hemisphere) radar with live blips, a sweeping beam, grids, and tunable controls. Connects to the Node.js backend (`http://localhost:3000`) via Socket.IO to receive live radar readings from the Arduino.

## Folder structure

```
front-end/
├── index.html              # Vite entry HTML
├── vite.config.js          # Vite configuration (dev server on port 5173)
├── package.json            # Project metadata + dependencies (react, react-dom, socket.io-client)
└── src/
    ├── main.jsx            # React entry point
    ├── App.jsx             # Orchestrator: wires socket + radar + panels
    ├── index.css           # All radar styles (neon semicircle theme)
    ├── components/
    │   ├── ControlPanel.jsx   # Left control panel (sliders, buttons, collapse toggle on project name)
    │   ├── StatsPanel.jsx     # Right stats panel (FPS, blips, sweep, port)
    │   └── Footer.jsx         # Footer text at bottom of page
    ├── hooks/
    │   ├── useSocket.js       # Socket.IO connection to the backend (port 3000)
    │   └── useRadar.js        # Radar canvas logic: sweep, blips, ping timers, draw loop
    └── util/
        ├── constants.js       # Radar constants & defaults (angles, speeds, hues, TTL)
        ├── math.js            # Pure math: angle conversion, coordinate transforms, clamping
        ├── blip.js            # Blip lifecycle: create, update, spawn, insert, remove nearest
        └── render.js          # Canvas drawing: grid, rings, beam, blips, vignette, labels
└── README.md               # this file
```

## Running the frontend

```bash
cd front-end
npm install
npm run dev
```

The Vite dev server starts on **http://localhost:5173** (default Vite port).

Open **http://localhost:5173** in your browser.

> The frontend connects to the backend at `http://localhost:3000` for Socket.IO. Make sure the backend is running first (see `back-end/README.md`).

## Controls (all in the UI)

| Control | What it does |
|---------|-------------|
| Sweep speed | How fast the beam rotates |
| Beam width (°) | Angular width of the sweeping wedge |
| Radar radius (%) | Size of the radar as % of the smaller screen dimension |
| Auto-spawn rate | Simulated blips per second (demo mode) |
| Base hue | Grid / inactive blip colour (HSL hue) |
| Beam hue | Sweep beam / active blip colour |
| Serial port | Arduino serial port (e.g. COM3) |

**Interactions:**
* Left-click in the upper half to add a manual blip.
* Right-click to remove the nearest blip.
* Left-drag to pan the view.
* Click the project name (`DRISHTI (दृष्टि)`) to collapse/expand the left panel.

**Blip lifetime:** Blips auto-expire after 3 seconds (TTL). They glow when the sweep beam passes over them, then fade out and disappear — no manual clear needed.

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
