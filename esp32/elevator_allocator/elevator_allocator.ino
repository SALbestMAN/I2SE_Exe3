// The ESP32 side of the smart elevator system.
// The simulator sends a request and the elevators' state, and the ESP32
// answers with the ID of the elevator that should take the passenger.
#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include "elevator.h"
#include "secrets.h"

const int LED_PIN = 21;
WebServer server(80);
unsigned long lastPrint = 0;

void readPassengers(JsonArray list, std::vector<Passenger>& result) {
  for (JsonArray p : list) {
    result.push_back(Passenger{p[0].as<int>(), p[1].as<int>(), p[2].as<int>()});
  }
}

Elevator readElevator(JsonObject data) {
  Elevator e;
  e.capacity = data["capacity"];
  e.doorOpenS = data["door_open_s"];
  e.doorCloseS = data["door_close_s"];
  e.boardingS = data["boarding_s"];
  e.maxSpeed = data["max_speed"];
  e.acceleration = data["acceleration"];
  e.position = data["position"];
  e.speed = data["speed"];
  e.direction = data["direction"];
  e.hasTarget = !data["target"].isNull();
  e.target = data["target"] | 0;
  e.emptyGoal = data["empty_goal"] | 0;
  for (int floor : data["floors"].as<JsonArray>()) e.floors.push_back(floor);
  e.doorAction = (DoorAction)data["door_action"].as<int>();
  e.doorPassenger = data["door_passenger"];
  e.doorTimeLeft = data["door_time_left"];
  readPassengers(data["waiting"], e.waiting);
  readPassengers(data["passengers"], e.inside);
  return e;
}

void handleRoot() {
  server.send(200, "text/plain", "Hello from the ESP32, version 2");}

// Get: {"request_id": "P1", "src": 0, "dst": 5, "elevators": [...]}
// Answer: {"request_id": "P1", "elevator_id": "A"}
void handleChoose() {
  JsonDocument message;
  if (deserializeJson(message, server.arg("plain")) || message["elevators"].size() == 0) {
    server.send(400, "text/plain", "Bad message");
    return;
  }
  rgbLedWrite(LED_PIN, 0, 0, 60);           // bright while thinking
  unsigned long start = micros();

  Passenger passenger{-2, message["src"].as<int>(), message["dst"].as<int>()};
  const char* bestId = "";
  double bestCost = 0;
  bool found = false;
  for (JsonObject data : message["elevators"].as<JsonArray>()) {
    double c = cost(readElevator(data), passenger);
    if (!found || c < bestCost) {
      bestId = data["id"];
      bestCost = c;
      found = true;
    }
  }

  JsonDocument answer;
  answer["request_id"] = message["request_id"];
  answer["elevator_id"] = bestId;
  String text;
  serializeJson(answer, text);
  server.send(200, "application/json", text);

  Serial.printf("%s: %d -> %d  elevator %s  (%.1f ms)\n",
                message["request_id"].as<const char*>(), passenger.src, passenger.dst,
                bestId, (micros() - start) / 1000.0);
  rgbLedWrite(LED_PIN, 0, 0, 10);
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
  server.on("/choose", HTTP_POST, handleChoose);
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