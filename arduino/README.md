# Arduino — Ultrasonic Radar Sketch

This folder contains the Arduino firmware (`arduino.ino`) for the ultrasonic radar system.

## What it does

The sketch sweeps a servo motor from 15° to 165° (and back), triggers the HC-SR04 ultrasonic sensor at each angle, and streams readings over serial in the format:

```
angle,distance.
```

Example: `45,27.`

## Hardware wiring

| Arduino pin | HC-SR04 / Servo |
|-------------|-----------------|
| 11 | HC-SR04 Trig |
| 12 | HC-SR04 Echo |
| 13 | Servo signal |
| 5V / GND | Power (power the servo separately if possible) |

## Features

* **Moving-average filter** (configurable window) to smooth HC-SR04 jitter.
* **Distance sanity clamping** — readings beyond 40 cm or below 2 cm become 0 so they won't plot on the radar.
* **Configurable constants** at the top (pins, angle range 15–165°, step delay, baud).
* **Trailing `.` terminator** on every serial line so the Node parser splits readings reliably.
* **30 ms pulseIn timeout** — prevents the sketch from hanging ~1 second when no echo returns (disconnected sensor).

## How to upload

1. Wire the HC-SR04 and servo as shown in the table above.
2. Open `arduino/arduino.ino` in the Arduino IDE.
3. Select your board & port, then upload.
4. Open the Serial Monitor at **9600 baud** — you should see `angle,distance.` lines.

## Serial data format

```
angle,distance.
```

The Node.js backend (`back-end/`) reads this stream, parses the two numbers, and broadcasts them to the radar UI via Socket.IO.

## License

MIT
