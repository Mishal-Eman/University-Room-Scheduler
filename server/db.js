// SQLite database: schema, seed and small helpers.
// Uses the SQLite built into Node.js (22.5 or newer): no native modules to compile.
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'scheduler.db');

const raw = new DatabaseSync(DB_FILE);
raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// Small wrapper: prepare/exec plus a transaction() helper (BEGIN IMMEDIATE so concurrent writers queue up).
let depth = 0;
const db = {
  exec: (sql) => raw.exec(sql),
  prepare: (sql) => raw.prepare(sql),
  transaction: (fn) => (...args) => {
    if (depth > 0) return fn(...args);
    raw.exec('BEGIN IMMEDIATE');
    depth++;
    try {
      const result = fn(...args);
      raw.exec('COMMIT');
      return result;
    } catch (e) {
      try { raw.exec('ROLLBACK'); } catch (_) { /* already rolled back */ }
      throw e;
    } finally {
      depth--;
    }
  },
};

const nowIso = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','teacher')),
  status TEXT NOT NULL DEFAULT 'active', department TEXT, phone TEXT, bio TEXT, avatar TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS buildings (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  floors INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY, building_id TEXT NOT NULL REFERENCES buildings(id),
  name TEXT NOT NULL, capacity INTEGER NOT NULL DEFAULT 0, floor INTEGER NOT NULL DEFAULT 1,
  has_projector INTEGER NOT NULL DEFAULT 0, has_ac INTEGER NOT NULL DEFAULT 0, is_computer_lab INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY, classroom_id TEXT NOT NULL REFERENCES classrooms(id),
  user_id TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL,
  start_time TEXT NOT NULL, end_time TEXT NOT NULL, purpose TEXT NOT NULL DEFAULT '',
  description TEXT, attendees INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled','blocked')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bookings_room_date ON bookings(classroom_id, date);

-- IoT / smart room tables
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY, classroom_id TEXT NOT NULL UNIQUE REFERENCES classrooms(id), label TEXT NOT NULL DEFAULT '',
  api_key_hash TEXT NOT NULL, online INTEGER NOT NULL DEFAULT 0, radar_connected INTEGER,
  light_state TEXT NOT NULL DEFAULT 'OFF', light_confirmed INTEGER NOT NULL DEFAULT 0,
  ac_state TEXT NOT NULL DEFAULT 'NOT_INSTALLED', uptime_sec INTEGER, wifi_rssi INTEGER,
  firmware TEXT, last_heartbeat TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS automation_settings (
  classroom_id TEXT PRIMARY KEY REFERENCES classrooms(id),
  automation_enabled INTEGER NOT NULL DEFAULT 1, auto_light_enabled INTEGER NOT NULL DEFAULT 1,
  auto_ac_enabled INTEGER NOT NULL DEFAULT 0, inactivity_timeout_sec INTEGER NOT NULL DEFAULT 600,
  manual_override_active INTEGER NOT NULL DEFAULT 0, override_light_state TEXT, override_ac_state TEXT,
  override_expires_at TEXT, updated_by TEXT, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS room_state (
  classroom_id TEXT PRIMARY KEY REFERENCES classrooms(id),
  is_occupied INTEGER NOT NULL DEFAULT 0, last_presence_at TEXT, empty_since TEXT,
  moving_dist_cm INTEGER, stationary_dist_cm INTEGER, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS occupancy_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, classroom_id TEXT NOT NULL REFERENCES classrooms(id), device_id TEXT,
  occupied INTEGER NOT NULL, moving_dist_cm INTEGER, stationary_dist_cm INTEGER,
  light_state TEXT, ac_state TEXT, trigger_reason TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_occ_room_time ON occupancy_events(classroom_id, created_at);
CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, classroom_id TEXT, event_type TEXT NOT NULL,
  actor TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_log_room_time ON activity_logs(classroom_id, created_at);
CREATE INDEX IF NOT EXISTS idx_log_type ON activity_logs(event_type);
CREATE TABLE IF NOT EXISTS device_errors (
  id INTEGER PRIMARY KEY AUTOINCREMENT, classroom_id TEXT NOT NULL REFERENCES classrooms(id),
  device_id TEXT NOT NULL, component TEXT NOT NULL, error_code TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'WARNING', message TEXT NOT NULL DEFAULT '',
  resolved INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_err_open ON device_errors(resolved, classroom_id);
`);

function logActivity(classroomId, eventType, actor, details = '') {
  db.prepare('INSERT INTO activity_logs (classroom_id,event_type,actor,details,created_at) VALUES (?,?,?,?,?)')
    .run(classroomId || null, eventType, actor, details, nowIso());
}

// Create automation settings + room state rows for a classroom if missing.
function ensureSmartRoom(classroomId) {
  const t = nowIso();
  db.prepare('INSERT OR IGNORE INTO automation_settings (classroom_id, updated_at) VALUES (?,?)').run(classroomId, t);
  db.prepare('INSERT OR IGNORE INTO room_state (classroom_id, updated_at) VALUES (?,?)').run(classroomId, t);
}

function seed() {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c > 0) return;
  const t = nowIso();
  const prod = process.env.NODE_ENV === 'production';
  const adminPw = process.env.ADMIN_PASSWORD || 'admin123';
  const teacherPw = process.env.TEACHER_PASSWORD || 'teacher123';
  const insUser = db.prepare(`INSERT INTO users (id,name,email,password,role,status,department,phone,bio,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  insUser.run('user-admin', 'Admin User', 'admin@um-surabaya.ac.id', bcrypt.hashSync(adminPw, 10), 'admin', 'active',
    'Information Technology', '+62-812-3456-7890', 'System administrator.', t, t);
  insUser.run('user-teacher', 'Teacher User', 'teacher@um-surabaya.ac.id', bcrypt.hashSync(teacherPw, 10), 'teacher', 'active',
    'Informatics', '+62-876-5432-1098', 'Lecturer.', t, t);

  db.prepare(`INSERT INTO buildings (id,name,location,description,floors,created_at,updated_at) VALUES (?,?,?,?,?,?,?)`)
    .run('building-main', 'Main Building', 'UM Surabaya Campus', 'Smart classroom pilot building.', 4, t, t);
  const insRoom = db.prepare(`INSERT INTO classrooms (id,building_id,name,capacity,floor,has_projector,has_ac,is_computer_lab,description,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const insDev = db.prepare(`INSERT INTO devices (id,classroom_id,label,api_key_hash,created_at) VALUES (?,?,?,?,?)`);
  for (const n of ['404', '403', '402']) {
    const cid = `room-${n}`;
    insRoom.run(cid, 'building-main', n, 40, 4, 1, 1, 0, n === '404' ? 'Pilot smart room.' : 'Smart room.', t, t);
    ensureSmartRoom(cid);
    const key = process.env[`DEVICE_KEY_${n}`] || (prod ? crypto.randomBytes(24).toString('hex') : `dev-key-room-${n}`);
    insDev.run(`esp32-room-${n}`, cid, `ESP32 Room ${n}`, sha256(key), t);
    if (prod && !process.env[`DEVICE_KEY_${n}`]) console.log(`[seed] device key for esp32-room-${n}: ${key}  (shown once)`);
  }
  logActivity(null, 'SYSTEM_SEEDED', 'system', 'Initial data created');
  if (!prod) console.log('[seed] demo accounts: admin@um-surabaya.ac.id / teacher@um-surabaya.ac.id. Demo device keys: dev-key-room-404/403/402');
}
seed();

module.exports = { db, nowIso, uid, sha256, logActivity, ensureSmartRoom, DATA_DIR };
