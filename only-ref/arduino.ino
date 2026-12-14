// Arduino Ultrasonic Radar
// Sweeps a servo from 15 to 165 degrees and back,
// measures distance with an HC-SR04, and sends
// "angle,distance." over serial to the Node server.

#include <Servo.h>

const int trigPin = 11;
const int echoPin = 12;

Servo myServo;

long duration;
int distance;

const int numReadings = 3;
int readings[numReadings];
int readIndex = 0;
long total = 0;

void setup() {
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);
  Serial.begin(9600);
  myServo.attach(13);
  for (int i = 0; i < numReadings; i++) {
    readings[i] = 0;
  }
}

int smoothDistance(int newDistance) {
  total = total - readings[readIndex];
  readings[readIndex] = newDistance;
  total = total + readings[readIndex];
  readIndex = (readIndex + 1) % numReadings;
  return (int)(total / numReadings);
}

int calculateDistance() {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  duration = pulseIn(echoPin, HIGH);
  distance = duration * 0.034 / 2;
  return distance;
}

void loop() {
  for (int i = 15; i <= 165; i++) {
    myServo.write(i);
    delay(25);
    int smooth = smoothDistance(calculateDistance());
    Serial.print(i);
    Serial.print(",");
    Serial.print(smooth);
    Serial.print(".");
  }
  for (int i = 165; i > 15; i--) {
    myServo.write(i);
    delay(25);
    int smooth = smoothDistance(calculateDistance());
    Serial.print(i);
    Serial.print(",");
    Serial.print(smooth);
    Serial.print(".");
  }
}
