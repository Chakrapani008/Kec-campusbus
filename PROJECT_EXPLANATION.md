# Project Explanation — Kongu Engineering CampusBus

This document explains how **Kongu Engineering CampusBus** works from end to end in simple, beginner-friendly English so you can present and defend every module during project reviews and viva examinations.

---

## 1. System Architecture (How Everything Connects)

The application uses the **MERN Stack** (MongoDB, Express.js, React, Node.js) with **Socket.IO** for real-time updates:

```
[Driver Phone Browser] --(Geolocation API)--> [Express REST API /api/tracking/gps]
                                                         |
                                                         v
                                                   [MongoDB Atlas / Local]
                                                         |
                                                         v
[Student & Admin Browsers] <--(Socket.IO bus:location)-- [Socket.IO Server]
```

1. **Frontend (React + TypeScript + Vite):** Runs in the user's browser. It shows the Neo-Brutalist Role Selection homepage, login pages, and the Student, Driver, and Admin dashboards. It talks to the backend using **Axios** (for REST API calls) and **Socket.IO Client** (for live GPS updates).
2. **Backend (Node.js + Express.js + Socket.IO):** Receives API requests, checks JWT login tokens and user roles, saves/reads data from MongoDB via **Mongoose**, calculates geofencing and ETA, and broadcasts live updates only to authorized Socket.IO rooms.
3. **Database (MongoDB):** Stores users, buses, routes, schedules, trips, GPS locations, incidents, announcements, notifications, and audit logs in 10 structured collections.

---

## 2. Important Files Explained

### Backend (`kec-campusbus/backend/`)
- `server.js` — Starts the HTTP server, connects to MongoDB, and attaches the Socket.IO server.
- `app.js` — Configures Express security middleware (`helmet`, `cors`, rate limiting), JSON parsing, API routes, and centralized error handling.
- `config/env.js` & `config/db.js` — Loads `.env` settings safely and manages the MongoDB connection.
- `models/*.js` — Defines the 10 Mongoose schemas (`User`, `Bus`, `Route`, `Schedule`, `Trip`, `Location`, `Incident`, `Announcement`, `Notification`, `AuditLog`).
- `middleware/auth.js` — `protect` verifies the JWT token on every protected API request; `authorize(...roles)` ensures only allowed roles (`student`, `driver`, `admin`) can access a route.
- `services/etaService.js` — Computes Haversine distance between GPS coordinates, checks stop geofencing (`geofenceRadiusMeters`), optionally queries an external OSRM routing service, and calculates approximate ETA (returning `"ETA unavailable"` whenever speed or fresh GPS is missing).
- `services/fleetService.js` — Builds the live fleet snapshot for Student and Admin dashboards and flags buses whose GPS is older than 2 minutes as stale/offline.
- `sockets/socketHandler.js` — Authenticates every WebSocket handshake with JWT and places users into authorized rooms (`role:admin`, `bus:<busId>`, `route:<routeId>`).
- `scripts/initAdmin.js` & `scripts/seedDemo.js` — CLI scripts to safely initialize the Admin account and seed 5 demonstration KEC routes (*Gobichettipalayam, Erode, Bhavani, Tiruppur, Perundurai*).

### Frontend (`kec-campusbus/frontend/src/`)
- `pages/RoleSelectionPage.tsx` — The homepage (`/`) with the Neo-Brutalist 3-card layout, original cartoon SVGs (`BrandIllustrations.tsx`), tilted labels, and theme toggle.
- `pages/auth/*` — Separate role-specific login pages (`/login/student`, `/login/driver`, `/login/admin`), student signup (`/register/student`), and password recovery (`/forgot-password`).
- `context/AuthContext.tsx` & `ThemeContext.tsx` — Manages user login state, JWT storage, Socket.IO connection lifecycle, and Light/Dark mode.
- `components/LiveBusMap.tsx` — Interactive **React Leaflet** + OpenStreetMap component rendering the route polyline, ordered stops, and live/last-known bus markers.
- `pages/student/StudentDashboardPage.tsx` — Read-only student portal for tracking assigned or other KEC buses, searching routes, viewing schedules, and reading announcements.
- `pages/driver/DriverDashboardPage.tsx` — Mobile-first driver console with large buttons for starting/ending trips, sharing live GPS via `navigator.geolocation.watchPosition()`, confirming stops, and reporting emergencies.
- `pages/admin/AdminDashboardPage.tsx` (with `AdminFleetAndBuses.tsx` & `AdminPeopleAndOps.tsx`) — Full control center for managing buses, routes, drivers, student approvals, schedules, trips, incidents, announcements, and CSV reports.

---

## 3. How Key Modules Work

### Authentication & Role Security
- Passwords are never stored in plain text; they are hashed with **bcrypt** (`saltRounds = 10`).
- Students register publicly, but their `approvalStatus` starts as `"pending"`. They cannot log in until an Admin approves them.
- Drivers can only be created by an Admin, and Admin accounts are created only by the `initAdmin.js` script.
- Every API endpoint checks the JWT signature and `req.user.role` on the **server**, so changing anything in the browser cannot bypass security.

### Real-Time GPS Tracking & Socket.IO
1. Driver taps **START TRIP** (`POST /api/trips/start`) and **START GPS SHARING**.
2. Browser calls `navigator.geolocation.watchPosition()`, sending latitude, longitude, accuracy, and speed to `POST /api/tracking/gps`.
3. The backend checks that the requesting driver actually owns that bus and active trip, saves the point in the `locations` collection, updates the `trips` document, runs stop geofencing, and emits `bus:location` via Socket.IO to `role:admin`, `bus:<busId>`, and `route:<routeId>`.
4. Student and Admin maps move the bus marker immediately without reloading the page.
5. When the driver taps **END TRIP** or logs out, `navigator.geolocation.clearWatch()` immediately stops GPS tracking.

### Route & Geofencing Management
- Each route in MongoDB stores an ordered `stops` array with latitude, longitude, morning pickup time, evening drop time, and `geofenceRadiusMeters` (default 150m).
- Whenever a GPS coordinate arrives within a stop's geofence radius, that stop is automatically marked completed and `nextStop` advances. Drivers also have a manual **Confirm Arrival** button as a fallback.

---

## 4. Mentor Review & Viva Questions with Answers

**Q1: Why did you choose MongoDB for this project?**
**A:** Bus routes have variable-length arrays of ordered stops, and GPS/audit logs are document-shaped time-series records. MongoDB + Mongoose lets us store embedded ordered stops inside each `Route` document while indexing `Location` and `Trip` collections cleanly by `bus`, `trip`, and `timestamp`.

**Q2: How do you ensure a student or unauthorized user cannot send fake bus GPS locations?**
**A:** Two layers protect `POST /api/tracking/gps`: first, `authorize('driver')` rejects any student or admin token with HTTP `403`; second, the controller verifies in MongoDB that an `active` trip exists matching `{ _id: tripId, bus: busId, driver: req.user._id }`.

**Q3: How is ETA calculated, and what happens if GPS signal is lost?**
**A:** If an external routing service (`OSRM_BASE_URL`) is configured, the backend queries driving duration; otherwise it uses road-adjusted Haversine distance divided by live bus speed. If GPS coordinates are older than 2 minutes or speed is unavailable, the backend honestly returns `"ETA unavailable"` instead of guessing.

**Q4: How does Socket.IO know which students should receive which bus updates?**
**A:** During the Socket.IO handshake, the server verifies the JWT token and automatically joins the socket into `bus:<assignedBus>` and `route:<assignedRoute>` rooms (or allows students to subscribe to view a selected KEC route). Drivers cannot subscribe to other buses' rooms.

**Q5: Why does live GPS require HTTPS on mobile phones?**
**A:** Browsers classify `navigator.geolocation` as a sensitive hardware API and block it on insecure HTTP origins (except `localhost`). Deploying the frontend on Vercel and backend on Render provides HTTPS automatically.

**Q6: What is the difference between `isDemoData` routes and production routes?**
**A:** The 5 sample KEC routes (*Gobichettipalayam, Erode, Bhavani, Tiruppur, Perundurai*) are explicitly labeled `(Demo)` with `isDemoData: true` so evaluators know they are demonstration records. The isolated demo simulator only works on `isDemoData: true` buses and never touches real fleet records.
