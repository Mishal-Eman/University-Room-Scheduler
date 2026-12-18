# UM Surabaya Room Scheduler and Smart Room Automation

Classroom booking website with a live smart-room layer for Rooms 404 (pilot), 403 and 402.
React + TypeScript + Vite frontend, Node.js + Express backend, SQLite database (`server/data/scheduler.db`, created on first start; uses the SQLite built into Node, so Node 22.5 or newer is required).

## Run it

```bash
npm run setup          # installs frontend and backend dependencies (needs Node 22.5 or newer)
npm start              # builds the website and starts everything on http://localhost:5000
```
For development use two terminals: `npm run server:dev` (API on 5000) and `npm run dev` (website on 8080, proxies /api).
Set `TZ=Asia/Jakarta` on the server so booking times and "current booking" use local time.

Demo accounts (change the passwords before real use, see `server/.env.example`):
`admin@um-surabaya.ac.id / admin123` and `teacher@um-surabaya.ac.id / teacher123`.
The two "Demo" buttons on the login page appear only while `VITE_SHOW_DEMO_LOGIN=true` in `.env`.

## What is in it

**Booking (all connected to the database now)**
* Lecturers register (always as teacher), book rooms and see only their own bookings. A lecturer booking is `pending`; an admin confirms, blocks or cancels it.
* Overlaps are rejected inside one database transaction (HTTP 409). Cancelled bookings free the slot.
* Admins manage buildings, classrooms, users and all bookings. Admins are created only by another admin (Users page).

**Smart rooms (admin menu "Smart Rooms")**
* Live dashboard: occupied/empty, booking status shown separately, last presence, empty timer and time left before auto shutdown, radar state, light and AC state, heartbeat age, Wi-Fi signal, open faults. Refreshes every 4 s.
* Automation: master switch, automatic lighting/AC, inactivity timeout (default 600 s), manual override (Force ON/OFF) that returns to AUTO by itself.
* Devices: ESP32 status (ONLINE, DEGRADED, OFFLINE after 60 s without heartbeat), register a device and get its key once, rotate or remove keys, fault list.
* Activity logs: occupancy changes, light/AC changes, auto shutdowns, device online/offline, faults and recovery, overrides, bookings; filter by room, type and date.

The API contract for the ESP32 is in `docs/API.md`; `docs/esp32_client_example.ino` shows the firmware side (untested example).

## Try the smart room without hardware

```bash
npm run simulate -- --demo --timeout 10 --hb 5     # scripted: walk in, leave, auto shutdown, radar unplugged
npm run simulate                                   # interactive: type p / e / r then Enter
```
Open `/admin/live` while it runs. Demo device keys are `dev-key-room-404/403/402` (development only; in production random keys are printed once at first start, and each can be rotated on the Devices page).

## Look and feel
The theme follows the UMSURA Cybercampus portal (green `#0e7540` with gold `#e8b414`). Colours live in `tailwind.config.ts` (`umgreen`, `umgold`) and `src/index.css`. The logo files are `public/logo.png` (seal and wordmark) and `public/logo-mark.png` (seal only, also the favicon). They were cut from a screenshot, so replace them with the official high-resolution files when you have them, keeping the same names.

## Tests
`npm run test:server` runs 23 API tests (auth rules, booking overlaps, device keys, heartbeat, occupancy, overrides, expiry, faults, offline detection, logs).

## Changes made to the original code
* The booking and building pages used fake in-browser data and never called the backend; they now use the real API.
* `server/` replaced the in-memory data with SQLite; the unfinished `backend/` stub was removed.
* Security fixes: public registration can no longer create admins (the old "admin code" lived in the frontend), a lecturer can no longer approve their own booking or read other users' bookings, roles are read from the database on every request, JWT secret is random by default, login is rate limited, device keys are stored hashed.
* The seeded demo passwords now match their hashes (they did not before).

## Known limits
* Hardware (soldering of the D4184, AC interface, Wi-Fi firmware) is on the embedded side; the server treats AC as `NOT_INSTALLED` until the device reports otherwise.
* Use HTTPS (a reverse proxy such as nginx or Caddy) when exposing the server outside the campus network, and set `JWT_SECRET_KEY`.
* The server compares booking times in its own time zone; there is no multi-campus time zone support.

## Design pass

- Shared building blocks in `src/components/common/kit.tsx` (page header, stat cards, sections, empty states, status badges) and helpers in `src/lib/booking.ts`.
- Lecturer dashboard: greeting, next class card with countdown, real stats, upcoming list, quick actions.
- Booking page: pick a room, tap half-hour slots (free, selected, taken), live summary card, confirm dialog.
- My Bookings: Upcoming / Past / Cancelled / All tabs with counts, search, building filter.
- Admin dashboard: approvals waiting, today's schedule, live smart-room status panel.
