
/*
  ==============================================
       ARDUINO ULTRASONIC RADAR PROJECT
  ==============================================

  Hardware:
  - Arduino Uno
  - HC-SR04 Ultrasonic Sensor
  - SG90 Servo Motor

  Software:
  - Arduino IDE
  - Processing 4.5 (Java)

  Serial Data Format:
  angle,distance.

  Example:
  45,25.
  46,24.
*/


// ==============================================
// 1. IMPORT SERIAL COMMUNICATION LIBRARY
// ==============================================

import processing.serial.*;


// ==============================================
// 2. SERIAL COMMUNICATION VARIABLES
// ==============================================

Serial myPort;                 // Serial port object

String data = "";              // Incoming serial data
String angle = "";             // Servo angle
String distance = "";          // Measured distance

int iAngle = 0;                // Angle as an integer
int iDistance = 0;             // Distance as an integer

int index1;                    // Position of comma in serial data

float pixsDistance;            // Distance converted into pixels

String noObject;               // Object detection status


// ==============================================
// 3. SCREEN AND RADAR SETTINGS
// ==============================================

// Change COM5 to the port used by your Arduino
String portName = "COM5";

int baudRate = 9600;            // Must match Arduino baud rate

int maxDistance = 40;           // Maximum detection range in cm

color radarGreen = color(98, 245, 31);
color objectRed = color(255, 10, 10);


// ==============================================
// 4. SETUP FUNCTION
// ==============================================

void setup() {

  // Set the application window size
  size(1200, 700);

  // Enable smooth graphics
  smooth();

  // Display available serial ports in the console
  println("Available Serial Ports:");
  printArray(Serial.list());

  // Start serial communication with Arduino
  myPort = new Serial(this, portName, baudRate);

  // Read incoming data until a period (.) is received
  myPort.bufferUntil('.');

  println("Radar System Started!");
}


// ==============================================
// 5. MAIN DRAW FUNCTION
// ==============================================

void draw() {

  // Create a fading effect for the radar animation
  noStroke();
  fill(0, 4);

  // Draw a transparent rectangle over the radar area
  rect(0, 0, width, height - height * 0.065);

  // Set the radar drawing colour
  fill(radarGreen);

  // Draw all radar components
  drawRadar();

  // Draw the moving scanning line
  drawLine();

  // Draw detected objects
  drawObject();

  // Display angle, distance and other information
  drawText();
}


// ==============================================
// 6. SERIAL DATA READING FUNCTION
// ==============================================

void serialEvent(Serial myPort) {

  // Read incoming data until the period character
  data = myPort.readStringUntil('.');

  // Check whether data was received
  if (data == null) {
    return;
  }

  // Remove spaces and the ending period
  data = trim(data);
  data = data.substring(0, data.length() - 1);

  // Find the comma separating angle and distance
  index1 = data.indexOf(',');

  // Check whether the incoming data has a valid format
  if (index1 == -1) {
    return;
  }

  // Separate angle and distance
  angle = data.substring(0, index1).trim();

  distance = data.substring(index1 + 1).trim();

  // Validate the incoming values
  if (!angle.matches("\\d+") ||
      !distance.matches("\\d+")) {
    return;
  }

  // Convert String values into integers
  iAngle = int(angle);
  iDistance = int(distance);

  // Keep the angle within the servo's scanning range
  iAngle = constrain(iAngle, 15, 165);
}


// ==============================================
// 7. DRAW RADAR GRID
// ==============================================

void drawRadar() {

  // Move the origin to the bottom-centre of the screen
  pushMatrix();

  translate(width / 2, height - height * 0.074);

  // Configure radar grid appearance
  noFill();
  strokeWeight(2);
  stroke(radarGreen);

  // Draw four semicircular distance rings

  arc(0, 0,
      width - width * 0.0625,
      width - width * 0.0625,
      PI, TWO_PI);

  arc(0, 0,
      width - width * 0.27,
      width - width * 0.27,
      PI, TWO_PI);

  arc(0, 0,
      width - width * 0.479,
      width - width * 0.479,
      PI, TWO_PI);

  arc(0, 0,
      width - width * 0.687,
      width - width * 0.687,
      PI, TWO_PI);


  // Draw the horizontal centre line
  line(-width / 2, 0, width / 2, 0);


  // Draw the angle reference lines
  for (int i = 30; i <= 150; i += 30) {

    float x = (-width / 2) * cos(radians(i));
    float y = (-width / 2) * sin(radians(i));

    line(0, 0, x, y);
  }

  popMatrix();
}


// ==============================================
// 8. DRAW DETECTED OBJECTS
// ==============================================

void drawObject() {

  // Draw an object only if it is within the detection range
  if (iDistance > 0 && iDistance <= maxDistance) {

    pushMatrix();

    // Move the origin to the radar centre
    translate(width / 2, height - height * 0.074);

    // Set object indicator appearance
    strokeWeight(9);
    stroke(objectRed);

    // Convert distance in centimetres into screen pixels
    pixsDistance = iDistance *
                   ((height - height * 0.1666) * 0.025);

    // Calculate object position using polar coordinates
    float x1 = pixsDistance * cos(radians(iAngle));
    float y1 = -pixsDistance * sin(radians(iAngle));

    // Draw the detected object as a red line
    line(
      x1,
      y1,
      (width - width * 0.505) * cos(radians(iAngle)),
      -(width - width * 0.505) * sin(radians(iAngle))
    );

    popMatrix();
  }
}


// ==============================================
// 9. DRAW MOVING RADAR SCANNING LINE
// ==============================================

void drawLine() {

  pushMatrix();

  // Move origin to the radar centre
  translate(width / 2, height - height * 0.074);

  // Set scanning line appearance
  strokeWeight(9);
  stroke(30, 250, 60);

  // Calculate the endpoint using the current servo angle
  float x = (height - height * 0.12) *
            cos(radians(iAngle));

  float y = -(height - height * 0.12) *
            sin(radians(iAngle));

  // Draw the green scanning line
  line(0, 0, x, y);

  popMatrix();
}


// ==============================================
// 10. DRAW ANGLE LABELS
// ==============================================

void drawAngleLabel(float x, float y,
                    float rotation, String label) {

  // Save the current drawing settings
  pushMatrix();

  // Move to the label position
  translate(x, y);

  // Rotate the label
  rotate(radians(rotation));

  // Set text appearance
  fill(radarGreen);
  textSize(25);
  textAlign(CENTER, CENTER);

  // Display the angle
  text(label, 0, 0);

  // Restore drawing settings
  popMatrix();
}


// ==============================================
// 11. DISPLAY RADAR INFORMATION
// ==============================================

void drawText() {

  // Determine object detection status
  if (iDistance > 0 && iDistance <= maxDistance) {

    noObject = "In Range";

  } else {

    noObject = "Out of Range";
  }


  // Draw the bottom information panel
  noStroke();
  fill(0);

  rect(
    0,
    height - height * 0.0648,
    width,
    height * 0.0648
  );


  // Set text colour
  fill(radarGreen);

  // Display distance ring labels
  textSize(25);
  textAlign(LEFT, BASELINE);

  text("10cm", width - width * 0.3854,
       height - height * 0.0833);

  text("20cm", width - width * 0.281,
       height - height * 0.0833);

  text("30cm", width - width * 0.177,
       height - height * 0.0833);

  text("40cm", width - width * 0.0729,
       height - height * 0.0833);


  // Display project title
  textSize(40);

  text("Simple Circuits",
       width - width * 0.875,
       height - height * 0.0277);


  // Display current servo angle
  text("Angle: " + iAngle + " deg",
       width - width * 0.48,
       height - height * 0.0277);


  // Display measured distance
  text("Dist.: " +
       (iDistance > 0 ? iDistance + " cm" : "--"),
       width - width * 0.26,
       height - height * 0.0277);


  // Display object detection status
  textSize(20);

  text(noObject,
       width - width * 0.48,
       height - height * 0.075);


  // ==========================================
  // Display angle reference labels
  // ==========================================

  drawAngleLabel(
    width - width * 0.4994 +
    width / 2 * cos(radians(30)),
    height - height * 0.0907 -
    width / 2 * sin(radians(30)),
    60,
    "30°"
  );

  drawAngleLabel(
    width - width * 0.503 +
    width / 2 * cos(radians(60)),
    height - height * 0.0888 -
    width / 2 * sin(radians(60)),
    30,
    "60°"
  );

  drawAngleLabel(
    width - width * 0.507 +
    width / 2 * cos(radians(90)),
    height - height * 0.0833 -
    width / 2 * sin(radians(90)),
    0,
    "90°"
  );

  drawAngleLabel(
    width - width * 0.513 +
    width / 2 * cos(radians(120)),
    height - height * 0.07129 -
    width / 2 * sin(radians(120)),
    -30,
    "120°"
  );

  drawAngleLabel(
    width - width * 0.5104 +
    width / 2 * cos(radians(150)),
    height - height * 0.0574 -
    width / 2 * sin(radians(150)),
    -60,
    "150°"
  );

}
