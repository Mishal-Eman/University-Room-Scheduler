const express = require('express');
const bcrypt = require('bcryptjs');
const { db, uid, nowIso, logActivity } = require('../db');
const { generateToken, authenticateToken, requireAdmin, rateLimit, userOut, wrap } = require('../lib');

const r = express.Router();
const limiter = rateLimit({ windowMs: 60_000, max: 20 });

r.post('/auth/login', limiter, wrap((req, res) => {
  const { email, password } = req.body || {};
  const u = typeof email === 'string' ? db.prepare('SELECT * FROM users WHERE email=?').get(email.trim()) : null;
  if (!u || typeof password !== 'string' || !bcrypt.compareSync(password, u.password))
    return res.status(401).json({ error: 'Invalid email or password' });
  if (u.status !== 'active') return res.status(403).json({ error: 'Account is not active' });
  res.json({ user: userOut(u), token: generateToken(u) });
}));

// Public registration always creates a teacher. Admins are created by an existing admin (POST /api/users).
r.post('/auth/register', limiter, wrap((req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || String(password).length < 6)
    return res.status(400).json({ error: 'Name, email and a password of at least 6 characters are required' });
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(String(email).trim()))
    return res.status(400).json({ error: 'Email already exists' });
  const t = nowIso();
  const id = uid();
  db.prepare(`INSERT INTO users (id,name,email,password,role,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(id, String(name).trim(), String(email).trim(), bcrypt.hashSync(String(password), 10), 'teacher', 'active', t, t);
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  logActivity(null, 'USER_REGISTERED', u.email, 'teacher account');
  res.status(201).json({ user: userOut(u), token: generateToken(u) });
}));

r.get('/auth/user', authenticateToken, wrap((req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.userId);
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json(userOut(u));
}));

// Users
r.get('/users', authenticateToken, requireAdmin, wrap((req, res) => {
  res.json(db.prepare('SELECT * FROM users ORDER BY created_at').all().map(userOut));
}));

r.post('/users', authenticateToken, requireAdmin, wrap((req, res) => {
  const { name, email, password, role = 'teacher', status = 'active', department, phone, bio } = req.body || {};
  if (!name || !email || !password || String(password).length < 6)
    return res.status(400).json({ error: 'Name, email and a password of at least 6 characters are required' });
  if (!['admin', 'teacher'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(String(email).trim()))
    return res.status(400).json({ error: 'Email already exists' });
  const t = nowIso(); const id = uid();
  db.prepare(`INSERT INTO users (id,name,email,password,role,status,department,phone,bio,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, name, String(email).trim(), bcrypt.hashSync(String(password), 10), role, status, department || null, phone || null, bio || null, t, t);
  logActivity(null, 'USER_CREATED', req.user.email, `${email} (${role})`);
  res.status(201).json(userOut(db.prepare('SELECT * FROM users WHERE id=?').get(id)));
}));

r.put('/users/:id', authenticateToken, wrap((req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const admin = req.user.role === 'admin';
  if (!admin && req.user.userId !== u.id) return res.status(403).json({ error: 'Access denied' });
  const b = req.body || {};
  if (!admin && (b.role !== undefined || b.status !== undefined || b.email !== undefined))
    return res.status(403).json({ error: 'Only an admin can change role, status or email' });
  if (b.role !== undefined && !['admin', 'teacher'].includes(b.role)) return res.status(400).json({ error: 'Invalid role' });
  if (admin && u.id === req.user.userId && ((b.role && b.role !== 'admin') || (b.status && b.status !== 'active')))
    return res.status(400).json({ error: 'You cannot demote or deactivate your own account' });
  if (b.email && b.email !== u.email && db.prepare('SELECT 1 FROM users WHERE email=? AND id<>?').get(b.email, u.id))
    return res.status(400).json({ error: 'Email already exists' });
  if (b.password !== undefined && String(b.password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const n = {
    name: b.name ?? u.name, email: b.email ?? u.email, role: b.role ?? u.role, status: b.status ?? u.status,
    department: b.department ?? u.department, phone: b.phone ?? u.phone, bio: b.bio ?? u.bio, avatar: b.avatar ?? u.avatar,
    password: b.password ? bcrypt.hashSync(String(b.password), 10) : u.password,
  };
  db.prepare(`UPDATE users SET name=?,email=?,role=?,status=?,department=?,phone=?,bio=?,avatar=?,password=?,updated_at=? WHERE id=?`)
    .run(n.name, n.email, n.role, n.status, n.department, n.phone, n.bio, n.avatar, n.password, nowIso(), u.id);
  res.json(userOut(db.prepare('SELECT * FROM users WHERE id=?').get(u.id)));
}));

module.exports = r;
