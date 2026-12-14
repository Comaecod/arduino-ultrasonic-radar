# Radar Server (Node.js)

Backend for the Arduino Ultrasonic Radar UI.

## What it does

1. Opens the Arduino's serial port and parses `angle,distance.` readings.
2. Serves the radar UI (`ui/index.html` + assets) over HTTP.
3. Broadcasts live readings to browser clients via Socket.IO (`radar-data` event).
4. Lets the UI (re)open a serial port at runtime via the `serial-connect` event.

## Install

```bash
cd server
npm install
```

## Run

```bash
npm start
# or: node server.js
```

Server starts at **http://localhost:3000** (configurable via `HTTP_PORT`).

## Environment variables

| Variable | Default | Meaning |
|----------|---------|---------|
| `RADAR_PORT` | `COM3` | Arduino serial port |
| `RADAR_BAUD` | `9600` | Baud rate (must match the sketch) |
| `HTTP_PORT`  | `3000` | Web server port |

Example (Linux/Mac):

```bash
RADAR_PORT=/dev/ttyACM0 RADAR_BAUD=9600 HTTP_PORT=3000 npm start
```

Example (Windows PowerShell):

```powershell
$env:RADAR_PORT="COM3"; $env:RADAR_BAUD="9600"; npm start
```

## Serial data format

The Arduino sends lines like:

```
45,27.
```

The server strips the trailing `.`, splits on `,`, and emits:

```js
{ angle: 45, distance: 27, timestamp: 1700000000000 }
```

## UI serial control

From the browser, type a port in the control panel and click **Connect to Arduino**. The client emits a `serial-connect` Socket.IO event with `{ port, baud }`, and the server (re)opens that port.

## Endpoints

* `GET /` — radar UI
* `GET /api/health` — JSON health (`status`, `serialPort`, `baud`)
* Socket.IO events: `connect`, `disconnect`, `radar-data`, `serial-status`, `serial-connect`

## Shutdown

Press `Ctrl+C` — the serial port closes and the server exits cleanly.
