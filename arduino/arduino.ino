/*
 * ============================================================================
 *  ARDUINO ULTRASONIC RADAR — SENSOR SKETCH
 * ============================================================================
 *
 * Hardware:
 *   - Arduino Uno (or compatible)
 *   - HC-SR04 Ultrasonic Distance Sensor
 *   - SG90 (or similar) Servo Motor
 *
 * Connections:
 *   - HC-SR04 Trig  -> Arduino pin 11
 *   - HC-SR04 Echo  -> Arduino pin 12
 *   - Servo signal  -> Arduino pin 13
 *   - VCC / GND     -> 5V / GND (power servo separately if possible)
 *
 * Serial output format (to the Node.js server / UI):
 *   angle,distance.
 *   Example:  45,27.
 *   The trailing '.' marks the end of one reading so the receiver can parse
 *   reliably even if bytes occasionally arrive split across frames.
 *
 * How it works:
 *   1. Sweeps the servo back and forth across a configurable angle range.
 *   2. At each angle, fires the HC-SR04 and measures echo pulse width.
 *   3. Converts pulse width to centimetres using the speed of sound
 *      (approx. 343 m/s => distance_cm = duration_us * 0.034 / 2).
 *   4. Applies a moving-average filter to reduce jitter.
 *   5. Streams "angle,distance." over serial at 9600 baud.
 *
 * ============================================================================
 */

#include <Servo.h>

// ---------------------------------------------------------------------------
// PIN ASSIGNMENTS
// ---------------------------------------------------------------------------
const int trigPin = 11;   // HC-SR04 trigger (output)
const int echoPin = 12;   // HC-SR04 echo    (input)
const int servoPin = 13;  // Servo control signal

// ---------------------------------------------------------------------------
// SCAN CONFIGURATION (tune these for your hardware / environment)
// ---------------------------------------------------------------------------
const int angleStart = 15;     // Sweep start angle (degrees)
const int angleEnd   = 165;    // Sweep end angle   (degrees)
const int stepDelay  = 25;     // ms to wait at each angle for servo to settle
const int baudRate   = 9600;   // Serial baud rate (must match the server)

// ---------------------------------------------------------------------------
// SMOOTHING CONFIGURATION
// ---------------------------------------------------------------------------
// Number of distance readings to average. Higher = smoother but more lag.
const int numReadings = 3;

// ---------------------------------------------------------------------------
// DISTANCE SANITY FILTER
// ---------------------------------------------------------------------------
// HC-SR04 is unreliable outside roughly 2 cm .. 400 cm. Readings outside this
// window are clamped so the UI does not show wild spikes.
const int minValidDistance = 2;   // cm
// const int maxValidDistance = 400; // cm

// ---------------------------------------------------------------------------
// GLOBALS
// ---------------------------------------------------------------------------
Servo myServo;                       // Servo controller object

long duration;                       // Raw echo pulse width (microseconds)
int distance;                        // Raw computed distance (cm)

int readings[numReadings];           // Circular buffer for moving average
int readIndex = 0;                   // Current slot in the buffer
long total = 0;                      // Running sum of the buffer

// ============================================================================
// SETUP
// ============================================================================
void setup() {
  // Configure ultrasonic sensor pins
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);

  // Attach servo and park it at the start angle
  myServo.attach(servoPin);
  myServo.write(angleStart);

  // Initialise serial comms
  Serial.begin(baudRate);

  // Clear the smoothing buffer
  for (int i = 0; i < numReadings; i++) {
    readings[i] = 0;
  }

  // Small delay to let everything settle before the first sweep
  delay(200);
}

// ============================================================================
// MOVING-AVERAGE FILTER
// ============================================================================
// Keeps a sliding window of the last N distance readings and returns their
// average. This removes single-sample noise from the HC-SR04 without needing
// complex filtering code.
//
// Returns the smoothed distance in centimetres (integer).
// ============================================================================
int smoothDistance(int newDistance) {
  // Remove the oldest reading from the running total
  total = total - readings[readIndex];

  // Store the new reading
  readings[readIndex] = newDistance;

  // Add the new reading to the running total
  total = total + readings[readIndex];

  // Advance the circular buffer index
  readIndex = (readIndex + 1) % numReadings;

  // Return the integer average
  return (int)(total / numReadings);
}

// ============================================================================
// DISTANCE MEASUREMENT
// ============================================================================
// Sends a 10-us trigger pulse to the HC-SR04, then measures the duration of
// the HIGH echo pulse. The distance is derived from the speed of sound:
//
//   distance_cm = (duration_us * speed_of_sound_cm_per_us) / 2
//               = (duration_us * 0.034) / 2
//
// The division by 2 accounts for the sound travelling to the object and back.
//
// A timeout on pulseIn prevents the sketch from hanging if no echo returns.
//
// Returns the distance in centimetres, clamped to the valid window.
// ============================================================================
int calculateDistance() {
  // Ensure a clean low pulse before triggering
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);

  // 10-us HIGH trigger pulse
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  // Measure the echo pulse (with a built-in ~1s timeout inside pulseIn)
  duration = pulseIn(echoPin, HIGH, 30000);   // 30 ms timeout (~400 cm max range)

  // Convert microseconds to centimetres
  distance = (int)(duration * 0.034 / 2);

  // Clamp to sane physical limits so the UI never spikes.
  // Anything beyond 40 cm (or below minValidDistance) becomes 0 so it won't plot on the radar.
  if (distance > 40 || distance < minValidDistance) distance = 0;

  return distance;
}

// ============================================================================
// MAIN LOOP
// ============================================================================
// Sweeps the servo from angleStart to angleEnd and back again. At every angle
// it measures and smooths the distance, then streams "angle,distance." over
// serial. The leading '.' terminator lets the Node.js server split the stream
// into discrete readings reliably.
// ============================================================================
void loop() {
  // Outward sweep: start -> end
  for (int i = angleStart; i <= angleEnd; i++) {
    myServo.write(i);
    delay(stepDelay);

    int smooth = smoothDistance(calculateDistance());

    Serial.print(i);
    Serial.print(",");
    Serial.print(smooth);
    Serial.print(".");
  }

  // Return sweep: end -> start
  for (int i = angleEnd; i > angleStart; i--) {
    myServo.write(i);
    delay(stepDelay);

    int smooth = smoothDistance(calculateDistance());

    Serial.print(i);
    Serial.print(",");
    Serial.print(smooth);
    Serial.print(".");
  }
}
