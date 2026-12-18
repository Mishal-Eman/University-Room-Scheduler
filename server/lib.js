const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, sha256, DATA_DIR } = require('./db');

// JWT secret: env var, otherwise a random secret persisted in the data folder.
function loadSecret() {
  if (process.env.JWT_SECRET_KEY) return process.env.JWT_SECRET_KEY;
  const f = path.join(DATA_DIR, '.jwt_secret');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}
const JWT_SECRET = loadSecret();

const generateToken = (u) => jwt.sign({ userId: u.id, email: u.email, role: u.role }, JWT_SECRET, { expiresIn: '7d' });

function authenticateToken(req, res, next) {
  const h = req.headers.authorization;
  const token = h && h.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied' });
  try {
    const p = jwt.verify(token, JWT_SECRET);
    const u = db.prepare('SELECT id,email,role,status FROM users WHERE id=?').get(p.userId);
    if (!u || u.status !== 'active') return res.status(403).json({ error: 'Account is not active' });
    req.user = { userId: u.id, email: u.email, role: u.role }; // role always read from the database
    next();
  } catch (e) {
    res.status(403).json({ error: 'Invalid token' });
  }
}
const requireAdmin = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Access denied' });

// Device authentication with X-Device-Key (only a SHA-256 hash is stored).
function authenticateDevice(req, res, next) {
  const key = req.headers['x-device-key'];
  if (!key) return res.status(401).json({ error: 'Missing X-Device-Key' });
  const dev = db.prepare('SELECT * FROM devices WHERE api_key_hash=?').get(sha256(key));
  if (!dev) return res.status(401).json({ error: 'Invalid device key' });
  req.device = dev;
  next();
}

// Tiny in-memory rate limiter (per IP + route group).
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const k = req.ip + '|' + req.baseUrl + req.path;
    const t = Date.now();
    const arr = (hits.get(k) || []).filter((x) => t - x < windowMs);
    arr.push(t);
    hits.set(k, arr);
    if (arr.length > max) return res.status(429).json({ error: 'Too many attempts, try again later' });
    next();
  };
}

// Row mappers (snake_case rows to the camelCase JSON the frontend uses)
const userOut = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, status: u.status,
  department: u.department || undefined, phone: u.phone || undefined, bio: u.bio || undefined,
  avatar: u.avatar || undefined, createdAt: u.created_at, updatedAt: u.updated_at,
});
const buildingOut = (b) => ({
  id: b.id, name: b.name, location: b.location, description: b.description, floors: b.floors,
  createdAt: b.created_at, updatedAt: b.updated_at,
});
const classroomOut = (c) => ({
  id: c.id, buildingId: c.building_id, name: c.name, capacity: c.capacity, floor: c.floor,
  hasProjector: !!c.has_projector, hasAC: !!c.has_ac, isComputerLab: !!c.is_computer_lab,
  description: c.description, createdAt: c.created_at, updatedAt: c.updated_at,
});
const BOOKING_SELECT = `SELECT b.*, u.name AS user_name, u.email AS user_email, c.name AS room_name, bl.name AS building_name
  FROM bookings b JOIN users u ON u.id=b.user_id JOIN classrooms c ON c.id=b.classroom_id JOIN buildings bl ON bl.id=c.building_id`;
const bookingOut = (b, isAdmin = true) => ({
  id: b.id, classroomId: b.classroom_id, userId: b.user_id, userName: b.user_name,
  ...(isAdmin ? { userEmail: b.user_email } : {}),
  date: b.date, startTime: b.start_time, endTime: b.end_time, purpose: b.purpose,
  description: b.description || undefined, attendees: b.attendees, status: b.status,
  buildingName: b.building_name, roomName: b.room_name, createdAt: b.created_at, updatedAt: b.updated_at,
});

const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const wrap = (fn) => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };

module.exports = {
  JWT_SECRET, generateToken, authenticateToken, requireAdmin, authenticateDevice, rateLimit,
  userOut, buildingOut, classroomOut, bookingOut, BOOKING_SELECT, isTime, isDate, wrap,
};
