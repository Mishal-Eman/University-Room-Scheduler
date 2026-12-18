#!/usr/bin/env node
// ESP32 simulator: behaves like the Room 404 firmware (radar presence, light timeout, heartbeat, override)
// so the website and API can be tested before the real hardware is connected.
//
//   node tools/simulate-device.js                       (room 404 with the demo key)
//   node tools/simulate-device.js --room 403 --device esp32-room-403 --key dev-key-room-403
//   node tools/simulate-device.js --demo                (scripted walk-in, sit, leave, auto shutdown)
//
// While running, type  p + Enter = person present,  e + Enter = room empty,
// r + Enter = radar unplugged / plugged back,  q + Enter = quit.
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true] : null)).filter(Boolean));
const URL_BASE = (args.url || 'http://localhost:5000').replace(/\/$/, '');
const ROOM = String(args.room || '404');
const DEVICE = args.device || `esp32-room-${ROOM}`;
const KEY = args.key || `dev-key-room-${ROOM}`;
const HB_SEC = Number(args.hb) || 30;
const TIMEOUT_OVERRIDE = args.timeout ? Number(args.timeout) : null; // seconds, for quick tests

let settings = { automation_enabled: true, auto_light_enabled: true, auto_ac_enabled: false, inactivity_timeout_sec: 600, manual_override_active: false, override_light_state: null };
let present = false, radarOk = true, light = false, lastPresence = 0, lastReported = null;
const bootAt = Date.now();
const log = (...m) => console.log(new Date().toLocaleTimeString(), ...m);

async function post(path, body) {
  try {
    const r = await fetch(`${URL_BASE}/api/iot/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Key': KEY }, body: JSON.stringify({ room_id: ROOM, device_id: DEVICE, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { log(`! ${path} failed: ${r.status} ${j.error || ''}`); return null; }
    if (j.settings) settings = j.settings;
    return j;
  } catch (e) { log(`! ${path} network error: ${e.message}`); return null; }
}

const lightState = () => (light ? 'ON' : 'OFF');
const base = () => ({ light_state: lightState(), ac_state: 'NOT_INSTALLED', light_physical_confirmed: false });

async function reportOccupancy(reason) {
  await post('occupancy', { occupied: present, moving_distance_cm: present ? 60 : 0, stationary_distance_cm: present ? 55 : 0, trigger_reason: reason, ...base() });
  lastReported = present;
  log(`occupancy sent: ${present ? 'OCCUPIED' : 'EMPTY'} (${reason}), light ${lightState()}`);
}

async function heartbeat() {
  const r = await post('heartbeat', { radar_connected: radarOk, uptime_sec: Math.round((Date.now() - bootAt) / 1000), wifi_rssi: -58, firmware: 'sim-1.0', ...base() });
  if (r) log(`heartbeat ok, timeout ${settings.inactivity_timeout_sec}s, override ${settings.manual_override_active ? 'ON' : 'off'}`);
}

// Same decision rules as the firmware loop
async function tick() {
  const timeoutMs = (TIMEOUT_OVERRIDE ?? settings.inactivity_timeout_sec) * 1000;
  const now = Date.now();
  const detected = radarOk && present;
  if (detected) lastPresence = now;
  if (radarOk && detected !== lastReported) {
    if (detected && settings.automation_enabled && settings.auto_light_enabled && !settings.manual_override_active) light = true;
    await reportOccupancy(detected ? 'PRESENCE_DETECTED' : 'ABSENCE_DETECTED');
  }
  if (settings.manual_override_active && settings.override_light_state) {
    const want = settings.override_light_state === 'ON';
    if (want !== light) { light = want; log(`override applied: light ${lightState()}`); await reportOccupancy('MANUAL_OVERRIDE'); }
  } else if (light && !detected && settings.automation_enabled && settings.auto_light_enabled && now - lastPresence >= timeoutMs) {
    light = false;
    await reportOccupancy('EMPTY_TIMEOUT');
    log('auto shutdown: light OFF');
  }
}

(async () => {
  log(`simulating ${DEVICE} for room ${ROOM} against ${URL_BASE}`);
  await heartbeat();
  await reportOccupancy('BOOT');
  setInterval(heartbeat, HB_SEC * 1000);
  setInterval(tick, 500);
  if (args.demo) {
    const steps = [[3, () => (present = true), 'person walks in'], [20, () => (present = false), 'person leaves'], [40, () => { radarOk = false; }, 'radar unplugged'], [50, () => { radarOk = true; }, 'radar plugged back']];
    steps.forEach(([sec, fn, msg]) => setTimeout(() => { fn(); log(`DEMO: ${msg}`); }, sec * 1000));
    log('DEMO runs for about 60 s. Tip: add  --timeout 10  to see the auto shutdown quickly, and --hb 5 for fast heartbeats.');
  } else {
    process.stdin.on('data', (d) => {
      const c = String(d).trim().toLowerCase();
      if (c === 'p') { present = true; log('person present'); }
      else if (c === 'e') { present = false; log('room empty'); }
      else if (c === 'r') { radarOk = !radarOk; log(`radar ${radarOk ? 'plugged back' : 'unplugged'}`); }
      else if (c === 'q') process.exit(0);
    });
  }
})();
