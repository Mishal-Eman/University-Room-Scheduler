const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-'));
const request = require('supertest');
const app = require('../index');
const { db } = require('../db');
const { sweep } = require('../smart');

const api = request(app);
let admin, teacher, otherTeacher;
const KEY = { 'X-Device-Key': 'dev-key-room-404' };
const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-CA');
const login = async (email, password) => (await api.post('/api/auth/login').send({ email, password })).body.token;
const A = (t) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  admin = await login('admin@um-surabaya.ac.id', 'admin123');
  teacher = await login('teacher@um-surabaya.ac.id', 'teacher123');
  const r = await api.post('/api/auth/register').send({ name: 'Other', email: 'other@x.id', password: 'secret1', role: 'admin' });
  otherTeacher = r.body.token;
  expect(r.body.user.role).toBe('teacher'); // role in body is ignored
});

describe('auth and users', () => {
  test('seeded accounts can log in, bad password rejected', async () => {
    expect(admin).toBeTruthy(); expect(teacher).toBeTruthy();
    expect((await api.post('/api/auth/login').send({ email: 'admin@um-surabaya.ac.id', password: 'nope' })).status).toBe(401);
  });
  test('teacher cannot list users or change own role', async () => {
    expect((await api.get('/api/users').set(A(teacher))).status).toBe(403);
    const me = (await api.get('/api/auth/user').set(A(teacher))).body;
    expect((await api.put(`/api/users/${me.id}`).set(A(teacher)).send({ role: 'admin' })).status).toBe(403);
  });
  test('admin can create an admin user', async () => {
    const r = await api.post('/api/users').set(A(admin)).send({ name: 'A2', email: 'a2@x.id', password: 'secret1', role: 'admin' });
    expect(r.status).toBe(201); expect(r.body.role).toBe('admin'); expect(r.body.password).toBeUndefined();
  });
});

describe('bookings', () => {
  let id;
  test('teacher booking is pending and cannot self-confirm', async () => {
    const r = await api.post('/api/bookings').set(A(teacher)).send({ classroomId: 'room-404', date: tomorrow, startTime: '09:00', endTime: '10:00', purpose: 'Class' });
    expect(r.status).toBe(201); expect(r.body.status).toBe('pending'); expect(r.body.roomName).toBe('404'); id = r.body.id;
    const u = await api.put(`/api/bookings/${id}`).set(A(teacher)).send({ status: 'confirmed' });
    expect(u.status).toBe(403);
  });
  test('overlap is rejected, adjacent slot is allowed', async () => {
    const mk = (s, e) => api.post('/api/bookings').set(A(otherTeacher)).send({ classroomId: 'room-404', date: tomorrow, startTime: s, endTime: e });
    expect((await mk('09:30', '10:30')).status).toBe(409);
    expect((await mk('08:00', '09:30')).status).toBe(409);
    expect((await mk('09:00', '10:00')).status).toBe(409);
    expect((await mk('10:00', '11:00')).status).toBe(201);
  });
  test('invalid input rejected', async () => {
    const mk = (b) => api.post('/api/bookings').set(A(teacher)).send({ classroomId: 'room-404', date: tomorrow, ...b });
    expect((await mk({ startTime: '11:00', endTime: '10:00' })).status).toBe(400);
    expect((await mk({ startTime: '9am', endTime: '10:00' })).status).toBe(400);
    expect((await api.post('/api/bookings').set(A(teacher)).send({ classroomId: 'room-404', date: '2020-01-01', startTime: '09:00', endTime: '10:00' })).status).toBe(400);
  });
  test('other teacher cannot see or edit it, admin confirms, cancel frees the slot', async () => {
    expect((await api.get('/api/bookings').set(A(otherTeacher))).body.find((b) => b.id === id)).toBeUndefined();
    expect((await api.put(`/api/bookings/${id}`).set(A(otherTeacher)).send({ purpose: 'x' })).status).toBe(403);
    expect((await api.put(`/api/bookings/${id}`).set(A(admin)).send({ status: 'confirmed' })).body.status).toBe('confirmed');
    expect((await api.delete(`/api/bookings/${id}`).set(A(teacher))).status).toBe(204);
    const again = await api.post('/api/bookings').set(A(otherTeacher)).send({ classroomId: 'room-404', date: tomorrow, startTime: '09:00', endTime: '10:00' });
    expect(again.status).toBe(201);
  });
  test('availability marks booked slots', async () => {
    const r = await api.get(`/api/availability/room-404?date=${tomorrow}`).set(A(teacher));
    const s = r.body.timeSlots.find((x) => x.start === '09:00');
    expect(s.isAvailable).toBe(false); expect(s.booking.userEmail).toBeUndefined();
  });
});

describe('device endpoints', () => {
  test('missing or wrong key is rejected, device_id mismatch is rejected', async () => {
    expect((await api.post('/api/iot/heartbeat').send({})).status).toBe(401);
    expect((await api.post('/api/iot/heartbeat').set({ 'X-Device-Key': 'bad' }).send({})).status).toBe(401);
    expect((await api.post('/api/iot/heartbeat').set(KEY).send({ device_id: 'esp32-room-403' })).status).toBe(403);
    expect((await api.post('/api/iot/heartbeat').set(KEY).send({ room_id: '403' })).status).toBe(403);
  });
  test('heartbeat marks ONLINE and returns settings with 600 s default', async () => {
    const r = await api.post('/api/iot/heartbeat').set(KEY).send({ room_id: '404', device_id: 'esp32-room-404', radar_connected: true, light_state: 'OFF', ac_state: 'NOT_INSTALLED', uptime_sec: 12, wifi_rssi: -58 });
    expect(r.status).toBe(200); expect(r.body.settings.inactivity_timeout_sec).toBe(600); expect(r.body.settings.manual_override_active).toBe(false);
    const live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.device.status).toBe('ONLINE'); expect(live.device.radar).toBe('CONNECTED'); expect(live.device.wifiRssi).toBe(-58);
  });
  test('validation errors', async () => {
    expect((await api.post('/api/iot/occupancy').set(KEY).send({ occupied: 'yes' })).status).toBe(400);
    expect((await api.post('/api/iot/heartbeat').set(KEY).send({ light_state: 'MAYBE' })).status).toBe(400);
    expect((await api.post('/api/iot/heartbeat').set(KEY).send({ ac_state: 'HOT' })).status).toBe(400);
  });
  test('occupancy changes room state, empty timer starts, light logic is reported', async () => {
    const occ = await api.post('/api/iot/occupancy').set(KEY).send({ room_id: '404', device_id: 'esp32-room-404', occupied: true, moving_distance_cm: 68, stationary_distance_cm: 65, light_state: 'ON', ac_state: 'NOT_INSTALLED', trigger_reason: 'PRESENCE_DETECTED' });
    expect(occ.status).toBe(201); expect(occ.body.recorded_at).toBeTruthy();
    let live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.occupancy.occupied).toBe(true); expect(live.device.lightState).toBe('ON'); expect(live.situation).toBe('WALK_IN');
    await api.post('/api/iot/occupancy').set(KEY).send({ occupied: false, light_state: 'ON', trigger_reason: 'ABSENCE_DETECTED' });
    live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.occupancy.occupied).toBe(false); expect(live.occupancy.emptyForSec).toBeGreaterThanOrEqual(0);
    expect(live.occupancy.shutdownInSec).toBeLessThanOrEqual(600); expect(live.situation).toBe('IDLE');
    await api.post('/api/iot/occupancy').set(KEY).send({ occupied: false, light_state: 'OFF', trigger_reason: 'EMPTY_TIMEOUT' });
    live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.device.lightState).toBe('OFF'); expect(live.occupancy.shutdownInSec).toBeNull();
    const logs = (await api.get('/api/logs?room=404&type=AUTO_SHUTDOWN').set(A(admin))).body;
    expect(logs.items.length).toBe(1); expect(logs.items[0].actor).toBe('esp32-room-404');
  });
  test('a booking alone does not make the room occupied (BOOKED but EMPTY)', async () => {
    const d = new Date(); const date = d.toLocaleDateString('en-CA');
    const hh = (n) => String(n).padStart(2, '0');
    const start = d.getHours() === 0 ? '00:00' : `${hh(d.getHours())}:00`, endH = d.getHours() + 1;
    if (endH > 23) return; // skip in the last hour of the day
    const b = await api.post('/api/bookings').set(A(admin)).send({ classroomId: 'room-404', date, startTime: start, endTime: `${hh(endH)}:00` });
    expect(b.status).toBe(201);
    const live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.booking.status).toBe('BOOKED'); expect(live.occupancy.occupied).toBe(false); expect(live.situation).toBe('BOOKED_BUT_EMPTY');
    expect(live.device.lightState).toBe('OFF'); // the server never turns anything on because of a booking
    await api.post('/api/iot/occupancy').set(KEY).send({ occupied: true, light_state: 'ON' });
    expect((await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404').situation).toBe('ACTIVE_SESSION');
    await api.delete(`/api/bookings/${b.body.id}`).set(A(admin));
  });
});

describe('automation and overrides', () => {
  test('only admin can change settings, values are validated', async () => {
    expect((await api.put('/api/rooms/404/automation').set(A(teacher)).send({ inactivity_timeout_sec: 300 })).status).toBe(403);
    expect((await api.put('/api/rooms/404/automation').set(A(admin)).send({ inactivity_timeout_sec: 1 })).status).toBe(400);
    expect((await api.put('/api/rooms/404/automation').set(A(admin)).send({ auto_light_enabled: 'yes' })).status).toBe(400);
    const r = await api.put('/api/rooms/404/automation').set(A(admin)).send({ inactivity_timeout_sec: 300, auto_ac_enabled: true });
    expect(r.status).toBe(200); expect(r.body.inactivity_timeout_sec).toBe(300); expect(r.body.auto_ac_enabled).toBe(true);
    await api.put('/api/rooms/404/automation').set(A(admin)).send({ inactivity_timeout_sec: 600, auto_ac_enabled: false });
  });
  test('device can read its own settings but not another room', async () => {
    expect((await api.get('/api/rooms/404/automation').set(KEY)).status).toBe(200);
    expect((await api.get('/api/rooms/403/automation').set(KEY)).status).toBe(403);
    expect((await api.get('/api/rooms/404/automation')).status).toBe(401);
  });
  test('force lights ON reaches the device on its next heartbeat and is logged with the admin as actor', async () => {
    const p = await api.patch('/api/rooms/404/lighting').set(A(admin)).send({ light_state: 'ON', duration_min: 30 });
    expect(p.body.status).toBe('queued');
    const hb = await api.post('/api/iot/heartbeat').set(KEY).send({ light_state: 'OFF' });
    expect(hb.body.settings.manual_override_active).toBe(true); expect(hb.body.settings.override_light_state).toBe('ON');
    const logs = (await api.get('/api/logs?type=OVERRIDE_SET').set(A(admin))).body.items;
    expect(logs[0].actor).toBe('admin@um-surabaya.ac.id');
    const back = await api.patch('/api/rooms/404/lighting').set(A(admin)).send({ light_state: 'AUTO' });
    expect(back.body.manual_override_active).toBe(false);
  });
  test('override expires back to AUTO', async () => {
    await api.patch('/api/rooms/404/lighting').set(A(admin)).send({ light_state: 'OFF', duration_min: 5 });
    db.prepare("UPDATE automation_settings SET override_expires_at=? WHERE classroom_id='room-404'").run(new Date(Date.now() - 1000).toISOString());
    const hb = await api.post('/api/iot/heartbeat').set(KEY).send({});
    expect(hb.body.settings.manual_override_active).toBe(false); expect(hb.body.settings.override_light_state).toBeNull();
    expect((await api.get('/api/logs?type=OVERRIDE_EXPIRED').set(A(admin))).body.total).toBe(1);
  });
  test('enabling an override without choosing a state is rejected', async () => {
    expect((await api.put('/api/rooms/404/automation').set(A(admin)).send({ manual_override_active: true })).status).toBe(400);
  });
});

describe('faults, offline detection, device management', () => {
  test('radar disconnect from heartbeat raises a CRITICAL fault, DEGRADED status, then recovers', async () => {
    await api.post('/api/iot/heartbeat').set(KEY).send({ radar_connected: false });
    let live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.device.status).toBe('DEGRADED'); expect(live.activeFaults[0].errorCode).toBe('RADAR_DISCONNECTED');
    await api.post('/api/iot/heartbeat').set(KEY).send({ radar_connected: false }); // no duplicate
    expect((await api.get('/api/faults?resolved=false').set(A(admin))).body.length).toBe(1);
    await api.post('/api/iot/heartbeat').set(KEY).send({ radar_connected: true });
    live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.device.status).toBe('ONLINE'); expect(live.activeFaults.length).toBe(0);
    expect((await api.get('/api/logs?type=SENSOR_RECOVERED').set(A(admin))).body.total).toBe(1);
  });
  test('fault endpoint stores and de-duplicates', async () => {
    const f = { component: 'HLK_LD2410C', error_code: 'UART_TIMEOUT', severity: 'WARNING', message: 'no frames' };
    const a = await api.post('/api/iot/faults').set(KEY).send(f); const b = await api.post('/api/iot/faults').set(KEY).send(f);
    expect(a.status).toBe(201); expect(b.body.deduplicated).toBe(true); expect(b.body.error_id).toBe(a.body.error_id);
    expect((await api.post('/api/faults/' + a.body.error_id + '/resolve').set(A(admin))).status).toBe(200);
  });
  test('no heartbeat for over 60 s turns the device OFFLINE and logs it once; a heartbeat brings it back', async () => {
    db.prepare("UPDATE devices SET last_heartbeat=? WHERE id='esp32-room-404'").run(new Date(Date.now() - 90000).toISOString());
    sweep(); sweep();
    const live = (await api.get('/api/rooms/live').set(A(admin))).body.find((x) => x.name === '404');
    expect(live.device.status).toBe('OFFLINE');
    expect((await api.get('/api/logs?type=DEVICE_OFFLINE').set(A(admin))).body.total).toBe(1);
    await api.post('/api/iot/heartbeat').set(KEY).send({});
    expect((await api.get('/api/logs?type=DEVICE_ONLINE').set(A(admin))).body.total).toBeGreaterThanOrEqual(1);
  });
  test('register device, key shown once and works; rotate invalidates old key', async () => {
    const room = (await api.post('/api/classrooms').set(A(admin)).send({ buildingId: 'building-main', name: '401', capacity: 30, floor: 4 })).body;
    const d = await api.post('/api/devices').set(A(admin)).send({ deviceId: 'esp32-room-401', classroomId: room.id });
    expect(d.status).toBe(201); const key = d.body.apiKey;
    expect((await api.post('/api/iot/heartbeat').set({ 'X-Device-Key': key }).send({ room_id: '401' })).status).toBe(200);
    const rot = await api.post('/api/devices/esp32-room-401/rotate-key').set(A(admin));
    expect((await api.post('/api/iot/heartbeat').set({ 'X-Device-Key': key }).send({})).status).toBe(401);
    expect((await api.post('/api/iot/heartbeat').set({ 'X-Device-Key': rot.body.apiKey }).send({})).status).toBe(200);
    expect(JSON.stringify((await api.get('/api/devices').set(A(admin))).body)).not.toContain(rot.body.apiKey);
  });
  test('logs support filters and paging; teachers are blocked from IoT admin routes', async () => {
    const all = (await api.get('/api/logs?limit=5').set(A(admin))).body;
    expect(all.items.length).toBeLessThanOrEqual(5); expect(all.total).toBeGreaterThan(5);
    const today = new Date().toLocaleDateString('en-CA');
    expect((await api.get(`/api/logs?from=${today}&to=${today}`).set(A(admin))).body.total).toBe(all.total);
    for (const p of ['/api/rooms/live', '/api/logs', '/api/devices', '/api/faults']) expect((await api.get(p).set(A(teacher))).status).toBe(403);
  });
});
