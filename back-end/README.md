# Backend — Node.js Radar Server

This folder contains the Node.js backend for the Arduino Ultrasonic Radar project.

## What it does

1. Opens the serial port that the Arduino is attached to.
2. Parses the `angle,distance.` stream coming from the Arduino.
3. Serves the built React frontend (`front-end/dist`) over HTTP.
4. Broadcasts parsed radar readings to connected browser clients via WebSocket (Socket.IO) so the sweep can plot real detections.

## Folder structure

```
back-end/
├── .env                 # environment variables (RADAR_PORT, RADAR_BAUD, HTTP_PORT)
├── backend.js           # Entry point: wires config + server + serial, auto-connects to default port, starts listening, graceful shutdown
├── config.js            # Environment variables & defaults (loads .env via dotenv)
├── server.js            # Express + Socket.IO + HTTP setup, static frontend serving, health-check route
├── serial.js            # SerialPort open / read / close; parses "angle,distance." lines; broadcasts via Socket.IO
├── socketHandlers.js    # Socket.IO client connections & control events (serial-connect, serial-disconnect)
├── package.json         # Project metadata + dependencies
└── README.md            # this file
```

## Running the backend

```bash
cd back-end
npm install   # installs express, serialport, socket.io, dotenv, etc.
node backend.js
# or: npm start
```

By default the server listens on **http://localhost:3000** and tries to open serial port **COM3** at **9600 baud**.

## Environment variables

Create/edit `back-end/.env` to override defaults:

| Variable | Default | Description |
|----------|---------|-------------|
| `RADAR_PORT` | `COM3` | Serial port name (e.g. `COM5`, `/dev/ttyACM0`, `/dev/ttyUSB0`) |
| `RADAR_BAUD` | `9600` | Baud rate for the serial connection (must match Arduino sketch) |
| `HTTP_PORT` | `3000` | Web server port |

Example `.env`:

```bash
RADAR_PORT=/dev/ttyACM0
RADAR_BAUD=9600
HTTP_PORT=3000
```

## Serial control from the UI

The browser can emit a `serial-connect` Socket.IO event with `{ port, baud }` to (re)open a specific serial port at runtime. It can also emit `serial-disconnect` to close the port.

## Socket.IO events

| Event | Direction | Payload |
|-------|-----------|---------|
| `radar-data` | server → client | `{ angle, distance, timestamp }` |
| `serial-status` | server → client | `{ connected, port, error? }` |
| `serial-connect` | client → server | `{ port, baud }` |
| `serial-disconnect` | client → server | (none) |

## Health-check endpoint

```
GET http://localhost:3000/api/health
```

Returns `{ status: "ok" }`.

## License

MIT
