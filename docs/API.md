# IoT API contract (ESP32 and dashboard)

Base URL: `http://<server-ip>:5000/api` (the ESP32 must use the server's LAN address, never `localhost`).
All bodies are JSON. Device calls need the header `X-Device-Key: <key>`; the key is created on the Devices page (shown once) and only its SHA-256 hash is stored.
`room_id` may be the room name (`"404"`) and `device_id` must match the key (`"esp32-room-404"`), otherwise the server answers 403.

| Method and path | Who | Purpose |
|---|---|---|
| POST `/iot/heartbeat` | device | Health report every 30 s. Response carries the current settings. |
| POST `/iot/occupancy` | device | Presence change, light/AC change, auto shutdown. |
| POST `/iot/faults` | device | Hardware fault (de-duplicated while unresolved). |
| POST `/iot/faults/recover` | device | Mark a fault recovered: `{component, error_code?}`. |
| GET `/rooms/{room}/automation` | device or admin | Current settings. |
| PUT `/rooms/{room}/automation` | admin | Change flags, timeout, override. |
| PATCH `/rooms/{room}/lighting` | admin | Queue a lighting override: `{light_state: "ON"|"OFF"|"AUTO", duration_min?}`. |
| PATCH `/rooms/{room}/ac` | admin | Same for AC (`ac_state`). |
| GET `/rooms/live` | admin | Everything the live dashboard shows. |
| GET `/rooms/{room}/events` | admin | Recent occupancy events. |
| GET `/logs?room=&type=&from=&to=&limit=&offset=` | admin | Activity log, newest first. |
| GET `/devices`, POST `/devices`, POST `/devices/{id}/rotate-key`, DELETE `/devices/{id}` | admin | Device management. |
| GET `/faults?resolved=`, POST `/faults/{id}/resolve` | admin | Fault list. |

## Payloads

Heartbeat request (all fields optional except identity):
```json
{ "room_id": "404", "device_id": "esp32-room-404", "radar_connected": true,
  "light_state": "ON", "light_physical_confirmed": false, "ac_state": "NOT_INSTALLED",
  "uptime_sec": 1420, "wifi_rssi": -58, "firmware": "0.4.0" }
```
Heartbeat response:
```json
{ "status": "ok", "server_time": "2026-12-18T09:00:00.000Z", "heartbeat_interval_sec": 30,
  "settings": { "automation_enabled": true, "auto_light_enabled": true, "auto_ac_enabled": false,
    "inactivity_timeout_sec": 600, "manual_override_active": false,
    "override_light_state": null, "override_ac_state": null, "override_expires_at": null } }
```
Occupancy (`occupied` is required; `trigger_reason` is free text, use `PRESENCE_DETECTED`, `ABSENCE_DETECTED`, `EMPTY_TIMEOUT`, `MANUAL_OVERRIDE`, `BOOT`):
```json
{ "room_id": "404", "device_id": "esp32-room-404", "occupied": true,
  "moving_distance_cm": 68, "stationary_distance_cm": 65,
  "light_state": "ON", "ac_state": "NOT_INSTALLED", "trigger_reason": "PRESENCE_DETECTED" }
```
Send `occupied:false` when the radar first reports absence (the dashboard starts the "empty for" timer), then send `trigger_reason: "EMPTY_TIMEOUT"` with `light_state: "OFF"` when the timeout expires and the lights are switched off. The reason `EMPTY_TIMEOUT` is logged as AUTO_SHUTDOWN.

Fault:
```json
{ "room_id": "404", "device_id": "esp32-room-404", "component": "HLK_LD2410C",
  "error_code": "RADAR_DISCONNECTED", "severity": "CRITICAL", "message": "UART2 frames stopped" }
```
Severity is `INFO`, `WARNING` or `CRITICAL`. A heartbeat with `radar_connected:false` also raises `RADAR_DISCONNECTED` by itself, and `radar_connected:true` resolves it.

## Rules the server enforces

* **Booking and occupancy are separate.** Nothing in the API turns a device on because a booking exists. The dashboard combines them into ACTIVE_SESSION, BOOKED_BUT_EMPTY, WALK_IN or IDLE.
* **Allowed states.** `light_state`: `ON`/`OFF`. `ac_state`: `NOT_INSTALLED`, `UNKNOWN`, `COMMAND_SENT`, `ON`, `OFF`. Report `ON`/`OFF` for AC only when the controller can really verify it.
* **Logical vs physical light.** `light_state` is what the firmware decided. Send `light_physical_confirmed:true` only when the output was verified; the dashboard shows "physical output not confirmed" otherwise.
* **Offline.** No heartbeat for 60 s (`OFFLINE_AFTER_SEC`) marks the device OFFLINE and writes DEVICE_OFFLINE once; the next message writes DEVICE_ONLINE.
* **Overrides.** PATCH and PUT only queue an override. The device sees it in the next heartbeat response (`manual_override_active`, `override_light_state`). It expires after `override_duration_min` (default 60, `0` = no expiry) and the room returns to AUTO, logged as OVERRIDE_EXPIRED. The firmware should apply the override while `manual_override_active` is true and fall back to its own presence logic when it becomes false.
* **Safe behaviour when the server is unreachable** is decided in firmware; recommended: keep running the local presence logic with the last known timeout.

## curl examples
```bash
curl -X POST http://localhost:5000/api/iot/heartbeat -H "Content-Type: application/json" \
  -H "X-Device-Key: dev-key-room-404" -d '{"room_id":"404","device_id":"esp32-room-404","radar_connected":true,"light_state":"OFF"}'
```
