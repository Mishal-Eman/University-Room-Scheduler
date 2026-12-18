const express = require('express');
const crypto = require('crypto');
const { db, nowIso, sha256, logActivity, ensureSmartRoom } = require('../db');
const { authenticateToken, requireAdmin, authenticateDevice, wrap } = require('../lib');
const smart = require('../smart');

const r = express.Router();
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const LIGHT = ['ON', 'OFF'];
const AC = ['NOT_INSTALLED', 'UNKNOWN', 'COMMAND_SENT', 'ON', 'OFF'];
const SEVERITY = ['INFO', 'WARNING', 'CRITICAL'];
const int = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.round(Number(v)) : null);

// Resolve a room reference (classroom id or room name like "404").
function findRoom(ref) {
  return db.prepare('SELECT * FROM classrooms WHERE id=? OR name=? ORDER BY (id=?) DESC LIMIT 1').get(ref, ref, ref);
}

// ============ Device facing endpoints (X-Device-Key) ============
const dev = express.Router();
dev.use(authenticateDevice);

// Validates room_id/device_id in the body against the authenticated device.
function checkIdentity(req, res) {
  const b = req.body || {};
  if (b.device_id !== undefined && b.device_id !== req.device.id) { bad(res, 'device_id does not match the device key', 403); return null; }
  const room = db.prepare('SELECT * FROM classrooms WHERE id=?').get(req.device.classroom_id);
  if (b.room_id !== undefined && String(b.room_id) !== room.id && String(b.room_id) !== room.name) { bad(res, 'room_id does not match this device', 403); return null; }
  return room;
}

function touchDevice(d, fields) {
  const t = nowIso();
  const was = db.prepare('SELECT online FROM devices WHERE id=?').get(d.id);
  const sets = ['last_heartbeat=?', 'online=1']; const vals = [t];
  for (const [k, v] of Object.entries(fields)) { if (v !== undefined) { sets.push(`${k}=?`); vals.push(v); } }
  db.prepare(`UPDATE devices SET ${sets.join(',')} WHERE id=?`).run(...vals, d.id);
  if (!was.online) logActivity(d.classroom_id, 'DEVICE_ONLINE', d.id, 'Device is back online');
  return t;
}

function syncRadarFault(d, radarConnected) {
  const open = db.prepare("SELECT * FROM device_errors WHERE device_id=? AND component='HLK_LD2410C' AND error_code='RADAR_DISCONNECTED' AND resolved=0").get(d.id);
  if (radarConnected === false && !open) {
    db.prepare(`INSERT INTO device_errors (classroom_id,device_id,component,error_code,severity,message,created_at) VALUES (?,?,?,?,?,?,?)`)
      .run(d.classroom_id, d.id, 'HLK_LD2410C', 'RADAR_DISCONNECTED', 'CRITICAL', 'Radar not responding (reported by heartbeat)', nowIso());
    logActivity(d.classroom_id, 'SENSOR_FAULT', d.id, 'RADAR_DISCONNECTED');
  } else if (radarConnected === true && open) {
    db.prepare('UPDATE device_errors SET resolved=1, resolved_at=? WHERE id=?').run(nowIso(), open.id);
    logActivity(d.classroom_id, 'SENSOR_RECOVERED', d.id, 'Radar connection restored');
  }
}

dev.post('/heartbeat', wrap((req, res) => {
  const room = checkIdentity(req, res); if (!room) return;
  const b = req.body || {};
  if (b.light_state !== undefined && !LIGHT.includes(b.light_state)) return bad(res, 'light_state must be ON or OFF');
  if (b.ac_state !== undefined && !AC.includes(b.ac_state)) return bad(res, `ac_state must be one of ${AC.join(', ')}`);
  if (b.radar_connected !== undefined && typeof b.radar_connected !== 'boolean') return bad(res, 'radar_connected must be boolean');
  const prevLight = req.device.light_state;
  const t = touchDevice(req.device, {
    radar_connected: b.radar_connected === undefined ? undefined : +b.radar_connected,
    light_state: b.light_state, ac_state: b.ac_state,
    light_confirmed: b.light_physical_confirmed === undefined ? undefined : +!!b.light_physical_confirmed,
    uptime_sec: b.uptime_sec === undefined ? undefined : int(b.uptime_sec), wifi_rssi: b.wifi_rssi === undefined ? undefined : int(b.wifi_rssi),
    firmware: b.firmware === undefined ? undefined : String(b.firmware).slice(0, 40),
  });
  if (b.radar_connected !== undefined) syncRadarFault(req.device, b.radar_connected);
  if (b.light_state && b.light_state !== prevLight) logActivity(room.id, b.light_state === 'ON' ? 'LIGHT_ON' : 'LIGHT_OFF', req.device.id, 'reported by heartbeat');
  const s = smart.getSettings(room.id);
  res.json({ status: 'ok', server_time: t, heartbeat_interval_sec: smart.HEARTBEAT_INTERVAL_SEC, settings: smart.settingsOut(s) });
}));

dev.post('/occupancy', wrap((req, res) => {
  const room = checkIdentity(req, res); if (!room) return;
  const b = req.body || {};
  if (typeof b.occupied !== 'boolean') return bad(res, 'occupied (boolean) is required');
  if (b.light_state !== undefined && !LIGHT.includes(b.light_state)) return bad(res, 'light_state must be ON or OFF');
  if (b.ac_state !== undefined && !AC.includes(b.ac_state)) return bad(res, `ac_state must be one of ${AC.join(', ')}`);
  const d = req.device;
  const prev = db.prepare('SELECT * FROM room_state WHERE classroom_id=?').get(room.id);
  const move = int(b.moving_distance_cm), stat = int(b.stationary_distance_cm);
  const reason = String(b.trigger_reason || (b.occupied ? 'PRESENCE_DETECTED' : 'ABSENCE_DETECTED')).slice(0, 40);
  const tx = db.transaction(() => {
    const t = touchDevice(d, {
      light_state: b.light_state, ac_state: b.ac_state,
      light_confirmed: b.light_physical_confirmed === undefined ? undefined : +!!b.light_physical_confirmed,
    });
    if (b.occupied) {
      db.prepare('UPDATE room_state SET is_occupied=1,last_presence_at=?,empty_since=NULL,moving_dist_cm=?,stationary_dist_cm=?,updated_at=? WHERE classroom_id=?').run(t, move, stat, t, room.id);
    } else {
      const since = prev.is_occupied || !prev.empty_since ? t : prev.empty_since;
      db.prepare('UPDATE room_state SET is_occupied=0,empty_since=?,moving_dist_cm=?,stationary_dist_cm=?,updated_at=? WHERE classroom_id=?').run(since, move, stat, t, room.id);
    }
    db.prepare(`INSERT INTO occupancy_events (classroom_id,device_id,occupied,moving_dist_cm,stationary_dist_cm,light_state,ac_state,trigger_reason,created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(room.id, d.id, +b.occupied, move, stat, b.light_state ?? d.light_state, b.ac_state ?? d.ac_state, reason, t);
    if (!!prev.is_occupied !== b.occupied || (!b.occupied && !prev.empty_since)) logActivity(room.id, b.occupied ? 'OCCUPIED' : 'EMPTY', d.id, reason);
    if (b.light_state && b.light_state !== d.light_state) logActivity(room.id, b.light_state === 'ON' ? 'LIGHT_ON' : 'LIGHT_OFF', d.id, reason);
    if (b.ac_state && b.ac_state !== d.ac_state) logActivity(room.id, 'AC_STATE_CHANGED', d.id, `${d.ac_state} to ${b.ac_state}`);
    if (reason === 'EMPTY_TIMEOUT' || reason === 'AUTO_SHUTDOWN') logActivity(room.id, 'AUTO_SHUTDOWN', d.id, `Empty timeout reached, light ${b.light_state || 'OFF'}`);
    return t;
  });
  const t = tx();
  res.status(201).json({ status: 'ok', room_id: room.name, recorded_at: t, settings: smart.settingsOut(smart.getSettings(room.id)) });
}));

dev.post('/faults', wrap((req, res) => {
  const room = checkIdentity(req, res); if (!room) return;
  const b = req.body || {};
  if (!b.component || !b.error_code) return bad(res, 'component and error_code are required');
  const severity = SEVERITY.includes(b.severity) ? b.severity : 'WARNING';
  touchDevice(req.device, {});
  const open = db.prepare('SELECT id FROM device_errors WHERE device_id=? AND component=? AND error_code=? AND resolved=0').get(req.device.id, b.component, b.error_code);
  if (open) return res.json({ status: 'ok', error_id: open.id, deduplicated: true });
  const info = db.prepare(`INSERT INTO device_errors (classroom_id,device_id,component,error_code,severity,message,created_at) VALUES (?,?,?,?,?,?,?)`)
    .run(room.id, req.device.id, String(b.component).slice(0, 40), String(b.error_code).slice(0, 60), severity, String(b.message || '').slice(0, 300), nowIso());
  logActivity(room.id, 'SENSOR_FAULT', req.device.id, `${b.component} ${b.error_code} (${severity})`);
  res.status(201).json({ status: 'ok', error_id: Number(info.lastInsertRowid) });
}));

dev.post('/faults/recover', wrap((req, res) => {
  const room = checkIdentity(req, res); if (!room) return;
  const { component, error_code } = req.body || {};
  if (!component) return bad(res, 'component is required');
  const rows = db.prepare(`SELECT id FROM device_errors WHERE device_id=? AND component=? AND resolved=0 ${error_code ? 'AND error_code=?' : ''}`)
    .all(...[req.device.id, component, ...(error_code ? [error_code] : [])]);
  for (const x of rows) db.prepare('UPDATE device_errors SET resolved=1, resolved_at=? WHERE id=?').run(nowIso(), x.id);
  if (rows.length) logActivity(room.id, 'SENSOR_RECOVERED', req.device.id, `${component} ${error_code || ''}`.trim());
  res.json({ status: 'ok', resolved: rows.length });
}));

r.use('/iot', dev);

// ============ Dashboard endpoints (admin JWT) ============
// Automation settings can also be read by the device itself (own room only).
r.get('/rooms/:id/automation', wrap((req, res, next) => {
  const room = findRoom(req.params.id);
  if (!room) return bad(res, 'Room not found', 404);
  const send = () => {
    const s = smart.getSettings(room.id);
    if (!s) return bad(res, 'This room is not a smart room', 404);
    res.json({ room_id: room.name, classroom_id: room.id, ...smart.settingsOut(s) });
  };
  if (req.headers['x-device-key']) {
    return authenticateDevice(req, res, () => (req.device.classroom_id === room.id ? send() : bad(res, 'Access denied', 403)));
  }
  authenticateToken(req, res, () => requireAdmin(req, res, send));
}));

const admin = express.Router();
admin.use(authenticateToken, requireAdmin);

admin.get('/rooms/live', wrap((req, res) => {
  const ids = db.prepare('SELECT classroom_id FROM automation_settings s JOIN classrooms c ON c.id=s.classroom_id ORDER BY c.name').all();
  res.json(ids.map((x) => smart.liveRoom(x.classroom_id)));
}));

admin.get('/rooms/:id/events', wrap((req, res) => {
  const room = findRoom(req.params.id);
  if (!room) return bad(res, 'Room not found', 404);
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  res.json(db.prepare('SELECT * FROM occupancy_events WHERE classroom_id=? ORDER BY id DESC LIMIT ?').all(room.id, limit).map((e) => ({
    id: e.id, occupied: !!e.occupied, movingDistanceCm: e.moving_dist_cm, stationaryDistanceCm: e.stationary_dist_cm,
    lightState: e.light_state, acState: e.ac_state, triggerReason: e.trigger_reason, createdAt: e.created_at,
  })));
}));

function applyOverride(room, actor, { light, ac, durationMin }) {
  const s = smart.getSettings(room.id);
  let l = s.override_light_state, a = s.override_ac_state;
  if (light !== undefined) l = light === 'AUTO' ? null : light;
  if (ac !== undefined) a = ac === 'AUTO' ? null : ac;
  const active = l || a ? 1 : 0;
  const mins = durationMin === undefined ? smart.OVERRIDE_DEFAULT_MIN : durationMin;
  const exp = active && mins > 0 ? new Date(Date.now() + mins * 60000).toISOString() : null;
  db.prepare(`UPDATE automation_settings SET manual_override_active=?,override_light_state=?,override_ac_state=?,override_expires_at=?,updated_by=?,updated_at=? WHERE classroom_id=?`)
    .run(active, l, a, exp, actor, nowIso(), room.id);
  logActivity(room.id, active ? 'OVERRIDE_SET' : 'OVERRIDE_CLEARED', actor,
    active ? `light=${l || 'AUTO'} ac=${a || 'AUTO'}${exp ? ` until ${exp}` : ' (no expiry)'}` : 'Back to AUTO');
}
const parseDuration = (v) => (v === undefined ? undefined : Number.isInteger(v) && v >= 0 && v <= 1440 ? v : NaN);

admin.put('/rooms/:id/automation', wrap((req, res) => {
  const room = findRoom(req.params.id);
  if (!room || !smart.getSettings(room.id)) return bad(res, 'Smart room not found', 404);
  const b = req.body || {};
  for (const k of ['automation_enabled', 'auto_light_enabled', 'auto_ac_enabled', 'manual_override_active'])
    if (b[k] !== undefined && typeof b[k] !== 'boolean') return bad(res, `${k} must be boolean`);
  if (b.inactivity_timeout_sec !== undefined && !(Number.isInteger(b.inactivity_timeout_sec) && b.inactivity_timeout_sec >= 5 && b.inactivity_timeout_sec <= 7200))
    return bad(res, 'inactivity_timeout_sec must be an integer from 5 to 7200');
  for (const k of ['override_light_state', 'override_ac_state'])
    if (b[k] !== undefined && b[k] !== null && !['ON', 'OFF'].includes(b[k])) return bad(res, `${k} must be ON, OFF or null`);
  const dur = parseDuration(b.override_duration_min);
  if (Number.isNaN(dur)) return bad(res, 'override_duration_min must be an integer from 0 to 1440 (0 = no expiry)');
  const s = smart.getSettings(room.id);
  const actor = req.user.email;
  const n = {
    automation_enabled: b.automation_enabled ?? !!s.automation_enabled, auto_light_enabled: b.auto_light_enabled ?? !!s.auto_light_enabled,
    auto_ac_enabled: b.auto_ac_enabled ?? !!s.auto_ac_enabled, inactivity_timeout_sec: b.inactivity_timeout_sec ?? s.inactivity_timeout_sec,
  };
  db.prepare('UPDATE automation_settings SET automation_enabled=?,auto_light_enabled=?,auto_ac_enabled=?,inactivity_timeout_sec=?,updated_by=?,updated_at=? WHERE classroom_id=?')
    .run(+n.automation_enabled, +n.auto_light_enabled, +n.auto_ac_enabled, n.inactivity_timeout_sec, actor, nowIso(), room.id);
  const changed = ['automation_enabled', 'auto_light_enabled', 'auto_ac_enabled', 'inactivity_timeout_sec'].filter((k) => b[k] !== undefined && b[k] !== (typeof n[k] === 'boolean' ? !!s[k] : s[k]));
  if (changed.length) logActivity(room.id, 'SETTINGS_CHANGED', actor, changed.map((k) => `${k}=${n[k]}`).join(', '));
  if (b.manual_override_active === false) applyOverride(room, actor, { light: 'AUTO', ac: 'AUTO' });
  else if (b.manual_override_active === true || b.override_light_state !== undefined || b.override_ac_state !== undefined) {
    if (b.manual_override_active === true && !b.override_light_state && !b.override_ac_state && !s.override_light_state && !s.override_ac_state)
      return bad(res, 'Choose ON or OFF for lights or AC when enabling an override');
    applyOverride(room, actor, { light: b.override_light_state === null ? 'AUTO' : b.override_light_state, ac: b.override_ac_state === null ? 'AUTO' : b.override_ac_state, durationMin: dur });
  }
  res.json({ room_id: room.name, classroom_id: room.id, ...smart.settingsOut(smart.getSettings(room.id)) });
}));

// Lighting / AC commands: these QUEUE an override. The device applies it on its next heartbeat and
// the confirmed state only changes when the device reports it.
for (const [path, field, allowed] of [['lighting', 'light', ['ON', 'OFF', 'AUTO']], ['ac', 'ac', ['ON', 'OFF', 'AUTO']]]) {
  admin.patch(`/rooms/:id/${path}`, wrap((req, res) => {
    const room = findRoom(req.params.id);
    if (!room || !smart.getSettings(room.id)) return bad(res, 'Smart room not found', 404);
    const state = (req.body || {})[`${field === 'light' ? 'light' : 'ac'}_state`];
    if (!allowed.includes(state)) return bad(res, `${field}_state must be ON, OFF or AUTO`);
    const dur = parseDuration((req.body || {}).duration_min);
    if (Number.isNaN(dur)) return bad(res, 'duration_min must be an integer from 0 to 1440');
    applyOverride(room, req.user.email, { [field]: state, durationMin: dur });
    res.json({ status: 'queued', room_id: room.name, ...smart.settingsOut(smart.getSettings(room.id)) });
  }));
}

// Devices
const deviceOut = (d) => {
  const faults = smart.openFaults(d.classroom_id);
  return { id: d.id, label: d.label, classroomId: d.classroom_id, roomName: d.room_name, status: smart.liveRoom(d.classroom_id).device.status,
    radar: d.radar_connected === null ? 'UNKNOWN' : d.radar_connected ? 'CONNECTED' : 'DISCONNECTED', lightState: d.light_state,
    lightPhysicalConfirmed: !!d.light_confirmed, acState: d.ac_state, lastHeartbeat: d.last_heartbeat, secondsSinceHeartbeat: smart.secondsSince(d.last_heartbeat),
    uptimeSec: d.uptime_sec, wifiRssi: d.wifi_rssi, firmware: d.firmware, openFaults: faults.length, createdAt: d.created_at };
};
const DEV_SELECT = 'SELECT d.*, c.name AS room_name FROM devices d JOIN classrooms c ON c.id=d.classroom_id';
admin.get('/devices', wrap((req, res) => res.json(db.prepare(`${DEV_SELECT} ORDER BY c.name`).all().map(deviceOut))));

admin.post('/devices', wrap((req, res) => {
  const { deviceId, classroomId, label = '' } = req.body || {};
  if (!/^[a-z0-9][a-z0-9_-]{2,40}$/i.test(deviceId || '')) return bad(res, 'deviceId must be 3-41 characters (letters, numbers, - or _)');
  if (!db.prepare('SELECT 1 FROM classrooms WHERE id=?').get(classroomId)) return bad(res, 'Classroom not found');
  if (db.prepare('SELECT 1 FROM devices WHERE id=? OR classroom_id=?').get(deviceId, classroomId)) return bad(res, 'That device id or classroom already has a device', 409);
  const key = crypto.randomBytes(24).toString('hex');
  db.transaction(() => {
    ensureSmartRoom(classroomId);
    db.prepare('INSERT INTO devices (id,classroom_id,label,api_key_hash,created_at) VALUES (?,?,?,?,?)').run(deviceId, classroomId, label || deviceId, sha256(key), nowIso());
  })();
  logActivity(classroomId, 'DEVICE_REGISTERED', req.user.email, deviceId);
  res.status(201).json({ ...deviceOut(db.prepare(`${DEV_SELECT} WHERE d.id=?`).get(deviceId)), apiKey: key, note: 'Copy this key now. It is stored hashed and cannot be shown again.' });
}));

admin.post('/devices/:id/rotate-key', wrap((req, res) => {
  const d = db.prepare('SELECT * FROM devices WHERE id=?').get(req.params.id);
  if (!d) return bad(res, 'Device not found', 404);
  const key = crypto.randomBytes(24).toString('hex');
  db.prepare('UPDATE devices SET api_key_hash=? WHERE id=?').run(sha256(key), d.id);
  logActivity(d.classroom_id, 'DEVICE_KEY_ROTATED', req.user.email, d.id);
  res.json({ id: d.id, apiKey: key, note: 'Copy this key now. The previous key no longer works.' });
}));

admin.delete('/devices/:id', wrap((req, res) => {
  const d = db.prepare('SELECT * FROM devices WHERE id=?').get(req.params.id);
  if (!d) return bad(res, 'Device not found', 404);
  db.prepare('DELETE FROM devices WHERE id=?').run(d.id);
  logActivity(d.classroom_id, 'DEVICE_REMOVED', req.user.email, d.id);
  res.status(204).send();
}));

// Activity logs and faults
admin.get('/logs', wrap((req, res) => {
  const w = []; const p = [];
  if (req.query.room) { const rm = findRoom(req.query.room); w.push('classroom_id=?'); p.push(rm ? rm.id : '-'); }
  if (req.query.type) { w.push('event_type=?'); p.push(String(req.query.type)); }
  if (req.query.from) { w.push('created_at>=?'); p.push(new Date(`${req.query.from}T00:00:00`).toISOString()); }
  if (req.query.to) { w.push('created_at<?'); p.push(new Date(new Date(`${req.query.to}T00:00:00`).getTime() + 86400000).toISOString()); }
  const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const limit = Math.min(Number(req.query.limit) || 50, 500); const offset = Number(req.query.offset) || 0;
  const total = db.prepare(`SELECT COUNT(*) c FROM activity_logs ${where}`).get(...p).c;
  const items = db.prepare(`SELECT l.*, c.name AS room_name FROM activity_logs l LEFT JOIN classrooms c ON c.id=l.classroom_id ${where.replace(/classroom_id/g, 'l.classroom_id').replace(/created_at/g, 'l.created_at').replace(/event_type/g, 'l.event_type')} ORDER BY l.id DESC LIMIT ? OFFSET ?`)
    .all(...p, limit, offset).map((l) => ({ id: l.id, roomId: l.classroom_id, roomName: l.room_name, eventType: l.event_type, actor: l.actor, details: l.details, createdAt: l.created_at }));
  res.json({ total, items, eventTypes: db.prepare('SELECT DISTINCT event_type FROM activity_logs ORDER BY event_type').all().map((x) => x.event_type) });
}));

admin.get('/faults', wrap((req, res) => {
  const where = req.query.resolved === 'true' ? 'WHERE e.resolved=1' : req.query.resolved === 'false' ? 'WHERE e.resolved=0' : '';
  res.json(db.prepare(`SELECT e.*, c.name AS room_name FROM device_errors e JOIN classrooms c ON c.id=e.classroom_id ${where} ORDER BY e.id DESC LIMIT 200`).all().map((e) => ({
    id: e.id, roomId: e.classroom_id, roomName: e.room_name, deviceId: e.device_id, component: e.component, errorCode: e.error_code,
    severity: e.severity, message: e.message, resolved: !!e.resolved, createdAt: e.created_at, resolvedAt: e.resolved_at,
  })));
}));
admin.post('/faults/:id/resolve', wrap((req, res) => {
  const e = db.prepare('SELECT * FROM device_errors WHERE id=?').get(req.params.id);
  if (!e) return bad(res, 'Fault not found', 404);
  db.prepare('UPDATE device_errors SET resolved=1, resolved_at=? WHERE id=?').run(nowIso(), e.id);
  logActivity(e.classroom_id, 'FAULT_RESOLVED', req.user.email, `${e.component} ${e.error_code}`);
  res.json({ status: 'ok' });
}));

r.use(admin);
module.exports = r;
