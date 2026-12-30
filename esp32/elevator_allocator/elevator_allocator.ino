// The ESP32 side of the smart elevator system.
// It connects to WiFi and answers messages from the simulator.
#include <WiFi.h>
#include <WebServer.h>
#include "secrets.h"

const int LED_PIN = 21;
WebServer server(80);
unsigned long lastPrint = 0;

void handleRoot() {
  server.send(200, "text/plain", "Hello from the ESP32");
}

void connectToWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {   // blink until connected
    Serial.println("Connecting to WiFi...");
    rgbLedWrite(LED_PIN, 0, 0, 40);
    delay(250);
    rgbLedWrite(LED_PIN, 0, 0, 0);
    delay(250);
  }
  WiFi.setSleep(false);                     // answer faster
  rgbLedWrite(LED_PIN, 0, 0, 10);           // steady light: connected
}

void setup() {
  Serial.begin(115200);
  connectToWifi();
  server.on("/", handleRoot);
  server.begin();
}

void loop() {
  server.handleClient();
  if (millis() - lastPrint > 5000) {        // show the address every 5 seconds
    lastPrint = millis();
    Serial.print("My address: http://");
    Serial.println(WiFi.localIP());
  }
}