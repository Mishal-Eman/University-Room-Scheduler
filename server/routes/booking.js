const express = require('express');
const { db, uid, nowIso, logActivity } = require('../db');
const { authenticateToken, requireAdmin, buildingOut, classroomOut, bookingOut, BOOKING_SELECT, isTime, isDate, wrap } = require('../lib');

const r = express.Router();
r.use(['/buildings', '/classrooms', '/bookings', '/availability'], authenticateToken);

const ACTIVE = "('pending','confirmed','blocked')"; // cancelled bookings free the slot
const todayStr = () => new Date().toLocaleDateString('en-CA');
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// ---------- Buildings ----------
r.get('/buildings', wrap((req, res) => {
  res.json(db.prepare('SELECT * FROM buildings ORDER BY name').all().map(buildingOut));
}));
r.post('/buildings', requireAdmin, wrap((req, res) => {
  const { name, location = '', description = '', floors = 1 } = req.body || {};
  if (!name) return bad(res, 'Building name is required');
  const t = nowIso(); const id = uid();
  db.prepare('INSERT INTO buildings (id,name,location,description,floors,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, name, location, description, Number(floors) || 1, t, t);
  res.status(201).json(buildingOut(db.prepare('SELECT * FROM buildings WHERE id=?').get(id)));
}));
r.put('/buildings/:id', requireAdmin, wrap((req, res) => {
  const b = db.prepare('SELECT * FROM buildings WHERE id=?').get(req.params.id);
  if (!b) return bad(res, 'Building not found', 404);
  const x = req.body || {};
  db.prepare('UPDATE buildings SET name=?,location=?,description=?,floors=?,updated_at=? WHERE id=?')
    .run(x.name ?? b.name, x.location ?? b.location, x.description ?? b.description, Number(x.floors) || b.floors, nowIso(), b.id);
  res.json(buildingOut(db.prepare('SELECT * FROM buildings WHERE id=?').get(b.id)));
}));
r.delete('/buildings/:id', requireAdmin, wrap((req, res) => {
  const b = db.prepare('SELECT * FROM buildings WHERE id=?').get(req.params.id);
  if (!b) return bad(res, 'Building not found', 404);
  if (db.prepare('SELECT 1 FROM classrooms WHERE building_id=?').get(b.id)) return bad(res, 'Cannot delete building with existing classrooms');
  db.prepare('DELETE FROM buildings WHERE id=?').run(b.id);
  res.status(204).send();
}));

// ---------- Classrooms ----------
r.get('/classrooms', wrap((req, res) => {
  const rows = req.query.buildingId
    ? db.prepare('SELECT * FROM classrooms WHERE building_id=? ORDER BY name').all(req.query.buildingId)
    : db.prepare('SELECT * FROM classrooms ORDER BY name').all();
  res.json(rows.map(classroomOut));
}));
r.post('/classrooms', requireAdmin, wrap((req, res) => {
  const { buildingId, name, capacity = 0, floor = 1, hasProjector = false, hasAC = false, isComputerLab = false, description = '' } = req.body || {};
  if (!name) return bad(res, 'Classroom name is required');
  if (!db.prepare('SELECT 1 FROM buildings WHERE id=?').get(buildingId)) return bad(res, 'Building not found');
  const t = nowIso(); const id = uid();
  db.prepare(`INSERT INTO classrooms (id,building_id,name,capacity,floor,has_projector,has_ac,is_computer_lab,description,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(id, buildingId, name, Number(capacity) || 0, Number(floor) || 1, +!!hasProjector, +!!hasAC, +!!isComputerLab, description, t, t);
  res.status(201).json(classroomOut(db.prepare('SELECT * FROM classrooms WHERE id=?').get(id)));
}));
r.put('/classrooms/:id', requireAdmin, wrap((req, res) => {
  const c = db.prepare('SELECT * FROM classrooms WHERE id=?').get(req.params.id);
  if (!c) return bad(res, 'Classroom not found', 404);
  const x = req.body || {};
  if (x.buildingId && !db.prepare('SELECT 1 FROM buildings WHERE id=?').get(x.buildingId)) return bad(res, 'Building not found');
  db.prepare(`UPDATE classrooms SET building_id=?,name=?,capacity=?,floor=?,has_projector=?,has_ac=?,is_computer_lab=?,description=?,updated_at=? WHERE id=?`)
    .run(x.buildingId ?? c.building_id, x.name ?? c.name, x.capacity ?? c.capacity, x.floor ?? c.floor,
      x.hasProjector === undefined ? c.has_projector : +!!x.hasProjector, x.hasAC === undefined ? c.has_ac : +!!x.hasAC,
      x.isComputerLab === undefined ? c.is_computer_lab : +!!x.isComputerLab, x.description ?? c.description, nowIso(), c.id);
  res.json(classroomOut(db.prepare('SELECT * FROM classrooms WHERE id=?').get(c.id)));
}));
r.delete('/classrooms/:id', requireAdmin, wrap((req, res) => {
  const c = db.prepare('SELECT * FROM classrooms WHERE id=?').get(req.params.id);
  if (!c) return bad(res, 'Classroom not found', 404);
  if (db.prepare('SELECT 1 FROM bookings WHERE classroom_id=?').get(c.id)) return bad(res, 'Cannot delete classroom with existing bookings');
  if (db.prepare('SELECT 1 FROM devices WHERE classroom_id=?').get(c.id)) return bad(res, 'Remove the device assigned to this classroom first');
  db.transaction(() => {
    db.prepare('DELETE FROM automation_settings WHERE classroom_id=?').run(c.id);
    db.prepare('DELETE FROM room_state WHERE classroom_id=?').run(c.id);
    db.prepare('DELETE FROM classrooms WHERE id=?').run(c.id);
  })();
  res.status(204).send();
}));

// ---------- Bookings ----------
function hasOverlap(classroomId, date, start, end, exceptId) {
  return !!db.prepare(`SELECT 1 FROM bookings WHERE classroom_id=? AND date=? AND status IN ${ACTIVE}
    AND start_time < ? AND ? < end_time AND id <> ?`).get(classroomId, date, end, start, exceptId || '');
}
function validateSlot({ classroomId, date, startTime, endTime }) {
  if (!db.prepare('SELECT 1 FROM classrooms WHERE id=?').get(classroomId)) return 'Classroom not found';
  if (!isDate(date)) return 'Date must be YYYY-MM-DD';
  if (!isTime(startTime) || !isTime(endTime)) return 'Times must be HH:MM';
  if (startTime >= endTime) return 'End time must be after start time';
  return null;
}
const getBooking = (id) => db.prepare(`${BOOKING_SELECT} WHERE b.id=?`).get(id);

r.get('/bookings', wrap((req, res) => {
  const admin = req.user.role === 'admin';
  const uidFilter = admin ? req.query.userId : req.user.userId; // teachers only ever see their own
  const rows = uidFilter
    ? db.prepare(`${BOOKING_SELECT} WHERE b.user_id=? ORDER BY b.date, b.start_time`).all(uidFilter)
    : db.prepare(`${BOOKING_SELECT} ORDER BY b.date, b.start_time`).all();
  res.json(rows.map((b) => bookingOut(b, admin)));
}));

r.post('/bookings', wrap((req, res) => {
  const admin = req.user.role === 'admin';
  const b = req.body || {};
  const err = validateSlot(b);
  if (err) return bad(res, err);
  if (b.date < todayStr()) return bad(res, 'Cannot book a date in the past');
  let status = admin ? 'confirmed' : 'pending';
  if (admin && ['confirmed', 'blocked', 'pending'].includes(b.status)) status = b.status;
  const owner = admin && b.userId && db.prepare('SELECT id FROM users WHERE id=?').get(b.userId) ? b.userId : req.user.userId;
  const id = uid(); const t = nowIso();
  const create = db.transaction(() => {
    if (hasOverlap(b.classroomId, b.date, b.startTime, b.endTime)) return false;
    db.prepare(`INSERT INTO bookings (id,classroom_id,user_id,date,start_time,end_time,purpose,description,attendees,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, b.classroomId, owner, b.date, b.startTime, b.endTime, b.purpose || '', b.description || null, Number(b.attendees) || 0, status, t, t);
    return true;
  });
  if (!create()) return bad(res, 'Classroom is not available for the selected time', 409);
  logActivity(b.classroomId, 'BOOKING_CREATED', req.user.email, `${b.date} ${b.startTime}-${b.endTime} (${status})`);
  res.status(201).json(bookingOut(getBooking(id), admin));
}));

r.put('/bookings/:id', wrap((req, res) => {
  const admin = req.user.role === 'admin';
  const cur = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
  if (!cur) return bad(res, 'Booking not found', 404);
  if (!admin && cur.user_id !== req.user.userId) return bad(res, 'Access denied', 403);
  const b = req.body || {};
  if (!admin && cur.status === 'cancelled') return bad(res, 'A cancelled booking cannot be edited');
  if (!admin && cur.status === 'blocked') return bad(res, 'Access denied', 403);

  const n = {
    classroomId: b.classroomId ?? cur.classroom_id, date: b.date ?? cur.date,
    startTime: b.startTime ?? cur.start_time, endTime: b.endTime ?? cur.end_time,
    purpose: b.purpose ?? cur.purpose, description: b.description ?? cur.description,
    attendees: b.attendees === undefined ? cur.attendees : Number(b.attendees) || 0, status: cur.status,
  };
  const err = validateSlot(n);
  if (err) return bad(res, err);
  const slotChanged = n.classroomId !== cur.classroom_id || n.date !== cur.date || n.startTime !== cur.start_time || n.endTime !== cur.end_time;

  if (b.status !== undefined) {
    if (!['pending', 'confirmed', 'cancelled', 'blocked'].includes(b.status)) return bad(res, 'Invalid status');
    if (!admin && b.status !== 'cancelled') return bad(res, 'Only an admin can approve or change booking status', 403);
    n.status = b.status;
  } else if (!admin && slotChanged && cur.status === 'confirmed') {
    n.status = 'pending'; // a lecturer changing an approved booking needs approval again
  }
  const save = db.transaction(() => {
    if (n.status !== 'cancelled' && hasOverlap(n.classroomId, n.date, n.startTime, n.endTime, cur.id)) return false;
    db.prepare(`UPDATE bookings SET classroom_id=?,date=?,start_time=?,end_time=?,purpose=?,description=?,attendees=?,status=?,updated_at=? WHERE id=?`)
      .run(n.classroomId, n.date, n.startTime, n.endTime, n.purpose, n.description, n.attendees, n.status, nowIso(), cur.id);
    return true;
  });
  if (!save()) return bad(res, 'Classroom is not available for the selected time', 409);
  logActivity(n.classroomId, n.status !== cur.status ? 'BOOKING_STATUS_CHANGED' : 'BOOKING_UPDATED', req.user.email, `${cur.id.slice(0, 8)} ${cur.status} to ${n.status}`);
  res.json(bookingOut(getBooking(cur.id), admin));
}));

// DELETE cancels (keeps history); the slot is freed immediately.
r.delete('/bookings/:id', wrap((req, res) => {
  const cur = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
  if (!cur) return bad(res, 'Booking not found', 404);
  if (req.user.role !== 'admin' && cur.user_id !== req.user.userId) return bad(res, 'Access denied', 403);
  db.prepare("UPDATE bookings SET status='cancelled', updated_at=? WHERE id=?").run(nowIso(), cur.id);
  logActivity(cur.classroom_id, 'BOOKING_CANCELLED', req.user.email, `${cur.date} ${cur.start_time}-${cur.end_time}`);
  res.status(204).send();
}));

// ---------- Availability ----------
r.get('/availability/:classroomId', wrap((req, res) => {
  const { date } = req.query;
  if (!isDate(date)) return bad(res, 'Date is required (YYYY-MM-DD)');
  const c = db.prepare('SELECT * FROM classrooms WHERE id=?').get(req.params.classroomId);
  if (!c) return bad(res, 'Classroom not found', 404);
  const bl = db.prepare('SELECT * FROM buildings WHERE id=?').get(c.building_id);
  const admin = req.user.role === 'admin';
  const day = db.prepare(`${BOOKING_SELECT} WHERE b.classroom_id=? AND b.date=? AND b.status IN ${ACTIVE}`).all(c.id, date);
  const pad = (n) => String(n).padStart(2, '0');
  const timeSlots = [];
  for (let h = 8; h < 20; h++) for (const m of [0, 30]) {
    const start = `${pad(h)}:${pad(m)}`;
    const end = m === 30 ? `${pad(h + 1)}:00` : `${pad(h)}:30`;
    const hit = day.find((x) => x.start_time < end && start < x.end_time);
    timeSlots.push({ start, end, isAvailable: !hit, booking: hit ? bookingOut(hit, admin) : undefined });
  }
  res.json({ classroom: classroomOut(c), building: buildingOut(bl), date, timeSlots });
}));

module.exports = r;
