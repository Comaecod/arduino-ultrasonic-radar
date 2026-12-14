# Arduino Ultrasonic Radar — Full Project

A complete ultrasonic radar system:

* **Arduino** (HC-SR04 + servo) sweeps and streams `angle,distance.` over serial.
* **Node.js server** reads the serial port and broadcasts readings via Socket.IO.
* **HTML/CSS/JS UI** renders a neon **semicircle (half-hemisphere)** radar with live blips, a sweeping beam, grids, and tunable controls.

> **Note:** The original reference files (`arduino.ino`, `radar.pde`, `index.html`) have been moved to `only-ref/` — they are kept only for reference and are not part of the active build.

---

## Folder structure

```
radar-build/
├── only-ref/                 # Original reference files (do not edit)
│   ├── arduino.ino
│   ├── radar.pde
│   └── index.html
├── arduino/                  # Arduino sketch (upload to the board)
│   └── arduino.ino
├── server/                   # Node.js backend
│   ├── package.json
│   └── server.js
├── ui/                       # Radar UI (HTML/CSS/JS)
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── radar.js
└── README.md                 # this file
```

---

## Hardware (Arduino side)

| Arduino pin | HC-SR04 / Servo |
|-------------|-----------------|
| 11          | HC-SR04 Trig    |
| 12          | HC-SR04 Echo    |
| 13          | Servo signal    |
| 5V / GND    | Power (power the servo separately if possible) |

1. Wire the HC-SR04 and servo as above.
2. Open `arduino/arduino.ino` in the Arduino IDE.
3. Select your board & port, then upload.
4. Open the Serial Monitor at **9600 baud** — you should see `angle,distance.` lines.

---

## Running the UI (Node.js server)

### 1. Install dependencies
```bash
cd server
npm install
```

### 2. Start the server
```bash
npm start
# or: node server.js
```

By default the server listens on **http://localhost:3000** and tries to open serial port **COM5** at **9600 baud**.

### 3. Open the UI
Visit **http://localhost:3000** in your browser.

### 4. Connect to the Arduino
In the UI control panel, type your Arduino's serial port (e.g. `COM5` on Windows, `/dev/ttyACM0` or `/dev/ttyUSB0` on Linux/Mac) and click **Connect to Arduino**. The server will open the port and live detections will appear on the radar.

> If you don't have an Arduino handy, the UI still works in **demo mode**: it auto-spawns simulated blips so you can see the sweep, grid, and glow in action.

---

## Configuration (all in the UI)

| Control | What it does |
|---------|--------------|
| Sweep speed | How fast the beam rotates (rad/s) |
| Beam width (°) | Angular width of the sweeping wedge |
| Glow | Neon glow intensity of the beam and blips |
| Radar radius (%) | Size of the radar as % of the smaller screen dimension |
| Auto-spawn rate | Simulated blips per second (demo mode) |
| Max blips | Maximum number of blips on screen |
| Base hue | Grid / inactive blip colour (HSL hue) |
| Beam hue | Sweep beam / active blip colour |
| Serial port | Arduino serial port (e.g. COM5) |

**Interactions:**
* **Left-click** anywhere in the upper half to add a manual blip.
* **Right-click** to remove the nearest blip.
* **Left-drag** to pan the view.
* **Clear Blips** removes all blips.
* **Pause Auto** stops simulated blip spawning.

---

## Semicircle (half-hemisphere) design

The original `index.html` drew a full circle. This rebuild renders a **half-hemisphere**:

* Radar origin is at the **bottom centre** of the canvas.
* The sweep spans the upper half-plane (angles 0° … 180°, matching the Arduino's 15°…165° servo range).
* Grid rings, radial reference lines, and the outer rim are drawn only over the semicircular arc, plus a horizontal diameter line at the base.
* All blips, the sweep beam, and the leading edge are confined to the upper half.

---

## Arduino sketch improvements (vs. reference)

The `arduino/arduino.ino` includes:

* **Moving-average filter** (configurable window) to smooth HC-SR04 jitter.
* **Distance sanity clamping** (2 cm … 400 cm) so wild spikes never reach the UI.
* **Configurable constants** at the top (pins, angle range 15–165°, step delay, baud).
* **Trailing `.` terminator** on every serial line so the Node parser splits readings reliably.
* Extensive comments explaining wiring, math, and each function.

---

## Serial data format

Arduino → Server → UI:

```
angle,distance.
```

Example: `45,27.`

The server strips the trailing `.`, parses the two numbers, and broadcasts `{ angle, distance, timestamp }` over Socket.IO as the `radar-data` event.

---

## License

MIT
