// Smart room logic shared by the IoT routes, the dashboard routes and the background sweep.
const { db, nowIso, logActivity } = require('./db');

const OFFLINE_AFTER_SEC = Number(process.env.OFFLINE_AFTER_SEC) || 60;
const HEARTBEAT_INTERVAL_SEC = Number(process.env.HEARTBEAT_INTERVAL_SEC) || 30;
const OVERRIDE_DEFAULT_MIN = Number(process.env.OVERRIDE_DEFAULT_MIN) || 60;

const secondsSince = (iso) => (iso ? Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)) : null);

function settingsOut(s) {
  return {
    automation_enabled: !!s.automation_enabled,
    auto_light_enabled: !!s.auto_light_enabled,
    auto_ac_enabled: !!s.auto_ac_enabled,
    inactivity_timeout_sec: s.inactivity_timeout_sec,
    manual_override_active: !!s.manual_override_active,
    override_light_state: s.override_light_state || null,
    override_ac_state: s.override_ac_state || null,
    override_expires_at: s.override_expires_at || null,
    updated_by: s.updated_by || null,
    updated_at: s.updated_at,
  };
}

// Returns the settings row, resetting an expired manual override back to AUTO first.
function getSettings(classroomId) {
  let s = db.prepare('SELECT * FROM automation_settings WHERE classroom_id=?').get(classroomId);
  if (!s) return null;
  if (s.manual_override_active && s.override_expires_at && Date.parse(s.override_expires_at) <= Date.now()) {
    db.prepare(`UPDATE automation_settings SET manual_override_active=0, override_light_state=NULL, override_ac_state=NULL,
      override_expires_at=NULL, updated_by='system', updated_at=? WHERE classroom_id=?`).run(nowIso(), classroomId);
    logActivity(classroomId, 'OVERRIDE_EXPIRED', 'system', 'Manual override expired, back to AUTO');
    s = db.prepare('SELECT * FROM automation_settings WHERE classroom_id=?').get(classroomId);
  }
  return s;
}

function openFaults(classroomId) {
  return db.prepare('SELECT * FROM device_errors WHERE classroom_id=? AND resolved=0 ORDER BY created_at DESC').all(classroomId);
}

function deviceStatus(dev, faults) {
  const age = secondsSince(dev.last_heartbeat);
  if (age === null || age > OFFLINE_AFTER_SEC) return 'OFFLINE';
  if (dev.radar_connected === 0 || faults.some((f) => f.severity === 'CRITICAL')) return 'DEGRADED';
  return 'ONLINE';
}

function currentBooking(classroomId) {
  const d = new Date();
  const date = d.toLocaleDateString('en-CA');
  const time = d.toTimeString().slice(0, 5);
  return db.prepare(`SELECT b.id,b.start_time,b.end_time,b.purpose,b.status,u.name AS user_name
    FROM bookings b JOIN users u ON u.id=b.user_id
    WHERE b.classroom_id=? AND b.date=? AND b.status IN ('confirmed','blocked','pending') AND b.start_time<=? AND ?<b.end_time
    ORDER BY CASE b.status WHEN 'pending' THEN 1 ELSE 0 END LIMIT 1`).get(classroomId, date, time, time);
}

// Full live picture of one smart room.
function liveRoom(classroomId) {
  const c = db.prepare(`SELECT c.*, bl.name AS building_name FROM classrooms c JOIN buildings bl ON bl.id=c.building_id WHERE c.id=?`).get(classroomId);
  if (!c) return null;
  const s = getSettings(classroomId);
  const st = db.prepare('SELECT * FROM room_state WHERE classroom_id=?').get(classroomId);
  const dev = db.prepare('SELECT * FROM devices WHERE classroom_id=?').get(classroomId);
  const faults = openFaults(classroomId);
  const bk = currentBooking(classroomId);
  const bookingStatus = !bk ? 'UNBOOKED' : bk.status === 'pending' ? 'PENDING' : 'BOOKED';

  const known = !!(dev && dev.last_heartbeat && st && (st.last_presence_at || st.empty_since));
  const occupied = !!(st && st.is_occupied);
  const emptyFor = !occupied && st && st.empty_since ? secondsSince(st.empty_since) : null;
  const timeout = s ? s.inactivity_timeout_sec : 600;
  const lightOn = dev && dev.light_state === 'ON';
  const shutdownIn = emptyFor !== null && s && s.automation_enabled && s.auto_light_enabled && lightOn && !s.manual_override_active
    ? Math.max(0, timeout - emptyFor) : null;

  let situation = 'UNKNOWN';
  if (known) {
    if (bookingStatus === 'BOOKED' && occupied) situation = 'ACTIVE_SESSION';
    else if (bookingStatus === 'BOOKED' && !occupied) situation = 'BOOKED_BUT_EMPTY';
    else if (bookingStatus !== 'BOOKED' && occupied) situation = 'WALK_IN';
    else situation = 'IDLE';
  }
  return {
    classroomId: c.id, name: c.name, buildingName: c.building_name, floor: c.floor, capacity: c.capacity, hasAC: !!c.has_ac,
    booking: { status: bookingStatus, current: bk ? { id: bk.id, start: bk.start_time, end: bk.end_time, purpose: bk.purpose, by: bk.user_name } : null },
    occupancy: {
      known, occupied, lastPresenceAt: st ? st.last_presence_at : null, emptySince: occupied ? null : st ? st.empty_since : null,
      emptyForSec: emptyFor, shutdownInSec: shutdownIn,
      movingDistanceCm: st ? st.moving_dist_cm : null, stationaryDistanceCm: st ? st.stationary_dist_cm : null,
    },
    situation,
    device: dev ? {
      id: dev.id, label: dev.label, status: deviceStatus(dev, faults),
      radar: dev.radar_connected === null ? 'UNKNOWN' : dev.radar_connected ? 'CONNECTED' : 'DISCONNECTED',
      lightState: dev.light_state, lightPhysicalConfirmed: !!dev.light_confirmed, acState: dev.ac_state,
      lastHeartbeat: dev.last_heartbeat, secondsSinceHeartbeat: secondsSince(dev.last_heartbeat),
      uptimeSec: dev.uptime_sec, wifiRssi: dev.wifi_rssi, firmware: dev.firmware,
    } : null,
    automation: s ? settingsOut(s) : null,
    activeFaults: faults.map((f) => ({ id: f.id, component: f.component, errorCode: f.error_code, severity: f.severity, message: f.message, createdAt: f.created_at })),
  };
}

// Background job: device online/offline transitions and override expiry.
function sweep() {
  for (const dev of db.prepare('SELECT * FROM devices').all()) {
    const age = secondsSince(dev.last_heartbeat);
    if (dev.online && (age === null || age > OFFLINE_AFTER_SEC)) {
      db.prepare('UPDATE devices SET online=0 WHERE id=?').run(dev.id);
      logActivity(dev.classroom_id, 'DEVICE_OFFLINE', 'system', `${dev.id}: no heartbeat for ${age}s`);
    }
    getSettings(dev.classroom_id); // applies override expiry
  }
}

module.exports = { OFFLINE_AFTER_SEC, HEARTBEAT_INTERVAL_SEC, OVERRIDE_DEFAULT_MIN, settingsOut, getSettings, openFaults, liveRoom, sweep, secondsSince };
