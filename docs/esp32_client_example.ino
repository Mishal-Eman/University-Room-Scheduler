// EXAMPLE ONLY (not compiled or tested on hardware). Adds Wi-Fi + the server API to the Phase 4 firmware.
// Needs: ArduinoJson (v7) and the ld2410 library you already use. Board: ESP32 Dev Module.
// Replace the placeholders, then adapt to your Phase 4 sketch.
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <ld2410.h>

const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASSWORD";
const char* SERVER    = "http://192.168.1.50:5000/api";   // server LAN IP, not localhost
const char* DEVICE_ID = "esp32-room-404";
const char* ROOM_ID   = "404";
const char* DEVICE_KEY = "PASTE_KEY_FROM_DEVICES_PAGE";

#define RADAR_RX_PIN 16
#define RADAR_TX_PIN 17
#define MOSFET_PWM_PIN 4
#define ONBOARD_LED_PIN 2

ld2410 radar;
bool lightIsOn = false, lastReportedPresence = false, firstReport = true;
unsigned long lastPresenceTime = 0, lastHeartbeat = 0, lastPrint = 0;
// Settings from the server (defaults until the first heartbeat answers)
unsigned long emptyHoldMs = 600000;      // inactivity_timeout_sec * 1000
bool automationEnabled = true, autoLight = true, overrideActive = false;
int overrideLight = -1;                  // -1 none, 0 OFF, 1 ON

bool postJson(const char* path, JsonDocument& body, JsonDocument& reply) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.begin(String(SERVER) + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  http.setTimeout(4000);
  body["room_id"] = ROOM_ID;
  body["device_id"] = DEVICE_ID;
  String out; serializeJson(body, out);
  int code = http.POST(out);
  bool ok = code >= 200 && code < 300;
  if (ok) deserializeJson(reply, http.getString());
  http.end();
  return ok;
}

void applySettings(JsonObject s) {
  automationEnabled = s["automation_enabled"] | true;
  autoLight = s["auto_light_enabled"] | true;
  emptyHoldMs = (unsigned long)(s["inactivity_timeout_sec"] | 600) * 1000UL;
  overrideActive = s["manual_override_active"] | false;
  const char* ol = s["override_light_state"] | "";
  overrideLight = strcmp(ol, "ON") == 0 ? 1 : strcmp(ol, "OFF") == 0 ? 0 : -1;
}

void setRoomLight(bool on) {
  if (on == lightIsOn) return;
  lightIsOn = on;
  digitalWrite(MOSFET_PWM_PIN, on ? HIGH : LOW);
  digitalWrite(ONBOARD_LED_PIN, on ? HIGH : LOW);
}

void sendOccupancy(bool present, const char* reason) {
  JsonDocument b, r;
  b["occupied"] = present;
  b["moving_distance_cm"] = radar.movingTargetDistance();
  b["stationary_distance_cm"] = radar.stationaryTargetDistance();
  b["light_state"] = lightIsOn ? "ON" : "OFF";
  b["light_physical_confirmed"] = false;   // set true only after you can verify the MOSFET output
  b["ac_state"] = "NOT_INSTALLED";
  b["trigger_reason"] = reason;
  if (postJson("/iot/occupancy", b, r) && r["settings"].is<JsonObject>()) applySettings(r["settings"]);
}

void sendHeartbeat() {
  JsonDocument b, r;
  b["radar_connected"] = radar.isConnected();
  b["light_state"] = lightIsOn ? "ON" : "OFF";
  b["light_physical_confirmed"] = false;
  b["ac_state"] = "NOT_INSTALLED";
  b["uptime_sec"] = millis() / 1000;
  b["wifi_rssi"] = WiFi.RSSI();
  b["firmware"] = "0.1-example";
  if (postJson("/iot/heartbeat", b, r) && r["settings"].is<JsonObject>()) applySettings(r["settings"]);
}

void setup() {
  Serial.begin(115200);
  pinMode(MOSFET_PWM_PIN, OUTPUT); pinMode(ONBOARD_LED_PIN, OUTPUT);
  digitalWrite(MOSFET_PWM_PIN, LOW); digitalWrite(ONBOARD_LED_PIN, LOW);
  Serial2.begin(256000, SERIAL_8N1, RADAR_RX_PIN, RADAR_TX_PIN);
  radar.begin(Serial2);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void loop() {
  radar.read();
  unsigned long now = millis();
  if (WiFi.status() != WL_CONNECTED && now - lastPrint > 5000) { lastPrint = now; WiFi.reconnect(); }  // simple reconnect

  if (radar.isConnected()) {
    bool present = radar.movingTargetDetected() || radar.stationaryTargetDetected();
    if (present) lastPresenceTime = now;

    // Local decision (works with or without the server)
    if (overrideActive && overrideLight != -1) {
      bool want = overrideLight == 1;
      if (want != lightIsOn) { setRoomLight(want); sendOccupancy(present, "MANUAL_OVERRIDE"); }
    } else if (automationEnabled && autoLight) {
      if (present) setRoomLight(true);
      else if (lightIsOn && now - lastPresenceTime >= emptyHoldMs) { setRoomLight(false); sendOccupancy(false, "EMPTY_TIMEOUT"); }
    }
    // Report every presence change
    if (firstReport || present != lastReportedPresence) {
      firstReport = false; lastReportedPresence = present;
      sendOccupancy(present, present ? "PRESENCE_DETECTED" : "ABSENCE_DETECTED");
    }
  }
  // Heartbeat every 30 s (also reports radar_connected=false, which raises the fault on the server)
  if (now - lastHeartbeat >= 30000UL) { lastHeartbeat = now; sendHeartbeat(); }
}
