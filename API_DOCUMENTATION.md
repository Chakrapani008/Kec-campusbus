# Kongu Engineering CampusBus — REST & Socket.IO API Documentation

Base URL: `http://localhost:5000/api`

All protected routes require `Authorization: Bearer <jwt_token>`.

## 1. Authentication (`/api/auth`)
- `POST /register/student` — Public student signup (created with `approvalStatus: "pending"`).
- `POST /login/student` — Student login via `identifier` (roll number or email) + `password`. Blocked if pending/rejected/deactivated.
- `POST /login/driver` — Driver login via `identifier` (driver ID or email) + `password`. Blocked if deactivated or logically deleted (`deletedAt != null`).
- `POST /login/admin` — Admin login via `email` + `password`.
- `POST /forgot-password` — Rate-limited password recovery; generates a single-use 30-minute reset token, stores only its SHA-256 hash in MongoDB, emails token + `FRONTEND_URL/forgot-password?token=...` link via Nodemailer/SMTP, and never exposes the token in the response.
- `POST /reset-password` — Validates SHA-256 reset token, updates password, clears token, increments `tokenVersion` to revoke prior sessions, disconnects active sockets, and returns user `role`.
- `GET /me` — Returns current authenticated user profile.
- `PUT /change-password` — Updates password after verifying `currentPassword`.
- `POST /logout` — Records logout in audit logs.

## 2. Buses (`/api/buses`)
- `GET /` — List buses (`?activeOnly=true`).
- `GET /:id` — Get single bus details.
- `POST /` *(Admin)* — Create bus (enforces unique `busNumber` & `registrationNumber`, prevents double-assigned drivers).
- `PUT /:id` *(Admin)* — Update bus details & assignments.
- `PATCH /:id/toggle-active` *(Admin)* — Activate/deactivate bus (blocked during active trip).

## 3. Routes & Stops (`/api/routes`)
- `GET /` — List routes (`?activeOnly=true`, `?search=...`).
- `GET /:id` — Get route with ordered stops.
- `POST /` *(Admin)* — Create route.
- `PUT /:id` *(Admin)* — Update route.
- `POST /:id/stops` *(Admin)* — Append ordered stop (`name`, `latitude`, `longitude`, `morningTime`, `eveningTime`).
- `PUT /:id/stops/reorder` *(Admin)* — Reorder stops via `stopIds` array.
- `DELETE /:id/stops/:stopId` *(Admin)* — Remove stop.

## 4. Schedules (`/api/schedules`)
- `GET /` — List schedules (`?shift=morning|evening`, `?routeId=...`).
- `POST /` *(Admin)* — Create morning/evening schedule (prevents conflicting time slots on same bus).
- `PUT /:id` *(Admin)* — Update schedule.
- `DELETE /:id` *(Admin)* — Delete schedule.

## 5. Trips (`/api/trips`)
- `GET /` *(Admin, Driver)* — List trips (Drivers only see their own trips).
- `POST /` *(Admin)* — Pre-create scheduled trip.
- `POST /start` *(Driver)* — Start active trip for driver's assigned or active temporary replacement bus (`shift`, optional `busId`). Blocks regular driver when replaced for that shift.
- `POST /:id/confirm-stop` *(Driver, Admin)* — Confirm arrival at stop index (geofence fallback).
- `PATCH /:id/status` *(Driver, Admin)* — Update `tripCondition` (`on_time`, `delayed`, `breakdown`), `delayMinutes`, or `status`. Closes open GPS sessions if admin marks trip `completed` or `cancelled`.
- `POST /:id/handover` *(Admin)* — Authorized mid-trip driver handover (`newDriverId`, `reason`). Closes outgoing driver's GPS session separately without altering historical driver snapshots.
- `POST /:id/end` *(Driver, Admin)* — End active trip, reset bus to `idle`, and close any remaining open GPS session without overwriting an already-recorded `gpsOffAt`.

## 6. Real-Time GPS & Fleet Tracking (`/api/tracking`)
- `GET /live` — Live fleet snapshot (`?busId=...`, `?routeId=...`) using centralized driver resolution, geofencing progress, next stop, stale detection (>2 min), and honest ETA.
- `GET /history/:tripId` — Recorded GPS breadcrumb history for a trip.
- `POST /gps` *(Driver)* — Authenticated GPS coordinate ingestion (`tripId`, `busId`, `latitude`, `longitude`, `accuracy`, `speed`, `heading`). Verifies driver owns active trip, atomically creates/updates `GpsSession`, computes geofence + ETA, and emits Socket.IO `bus:location` (plus `bus:activity` to `role:admin` on start/resume).
- `POST /gps/stop` *(Driver)* — Confirmed Stop GPS Sharing action (`tripId`, `busId`). Closes open `GpsSession` once (`gpsOffAt`), marks `Stopped`, and emits `bus:activity` to `role:admin`.
- `POST /simulate-demo` *(Admin)* — Isolated demonstration step simulator (strictly limited to `isDemoData: true` buses).

## 7. Students & Drivers (`/api/students`, `/api/drivers`)
- `GET /students/dashboard` *(Student)* — Student dashboard summary including `driverDetails`.
- `GET /students/driver-details` *(Student)* — Authorized driver contact card (`name`, `phone`, `profilePhotoUrl`, `busNumber`, `routeName`, `tripStatus`, `assignmentStatus`) for the student's assigned bus only (`403` for other buses).
- `GET /students` *(Admin)* — Search & filter students.
- `PATCH /students/:id/approval` *(Admin)* — Approve/reject pending student registration.
- `PATCH /students/:id/assign` *(Admin)* — Assign bus & route to student.
- `PATCH /students/:id/toggle-active` *(Admin)* — Activate/deactivate student.
- `GET /drivers/dashboard` *(Driver)* — Driver overview, assigned bus/route, active trip, schedules, `temporaryAssignments`, and `coveredShifts`.
- `GET /drivers` *(Admin)* — List active/non-deleted drivers (`deletedAt: null`).
- `GET /drivers/:id` *(Admin)* — View single driver details.
- `POST /drivers` *(Admin)* — Create driver account (rejects email/driverId of deleted drivers).
- `PUT /drivers/:id` *(Admin)* — Edit driver & bus/route assignment.
- `PATCH /drivers/:id/toggle-active` *(Admin)* — Activate/deactivate driver.
- `DELETE /drivers/:id` *(Admin)* — Logical deletion (`deletedAt`), blocks deletion during active trips (`409`), revokes JWT/Socket sessions, unassigns buses (`requiresDriverAssignment: true`), clears schedules, cancels/flags future replacements, preserves history, and records audit log.
- `GET /drivers/:id/trips` *(Admin)* — Driver trip history.

## 8. Bus Fee Receipts (`/api/bus-fees`)
- `GET /bus-fees/my-receipts` *(Student)* — List receipts belonging strictly to the authenticated student.
- `GET /bus-fees/:id`, `GET /bus-fees/my-receipts/:id` *(Student owner / Admin)* — View single receipt (enforces student ownership on direct ID access).
- `GET /bus-fees/:id/pdf`, `GET /bus-fees/my-receipts/:id/pdf` *(Student owner / Admin)* — Stream generated A4 PDF bus fee receipt (`application/pdf`).
- `GET /bus-fees/:id/uploaded`, `GET /bus-fees/my-receipts/:id/uploaded` *(Student owner / Admin)* — Stream private uploaded official receipt attachment (PDF/JPG/PNG/WEBP).
- `GET /bus-fees` *(Admin)* — Search (`name`, `rollNumber`, `receiptNumber`) and filter (`academicYear`, `paymentStatus`) with summary totals.
- `POST /bus-fees` *(Admin)* — Create fee receipt record (computes `remainingBalance` and `paymentStatus`; never auto-marks paid).
- `PUT /bus-fees/:id` *(Admin)* — Update fee record & recompute balance.
- `POST /bus-fees/:id/payments` *(Admin)* — Record verified instalment while preserving payment history.
- `POST /bus-fees/:id/upload` *(Admin)* — Upload private official receipt (`receiptFile` multipart, magic-byte validated).
- `POST /bus-fees/:id/generate` *(Admin)* — Generate official receipt from verified payment records.

## 9. Temporary Driver Replacements (`/api/replacements`) *(Admin)*
- `GET /replacements` — List replacement history (`?status=...&busId=...&date=...`), auto-syncing IST statuses (`Scheduled`, `Active`, `Completed`, `Cancelled`).
- `GET /replacements/effective/:busId` — Inspect centrally resolved effective driver for a bus/shift/date.
- `POST /replacements` — Create temporary replacement (`busId`, `routeId`, `replacementDriverId`, `startDate`, `endDate`, `shift`, `reason`, `reasonNotes`), enforcing conflict checks and notifying students without private reasons.
- `PUT /replacements/:id` — Modify active/scheduled replacement.
- `PATCH /replacements/:id/cancel` — Cancel active/scheduled replacement and notify stakeholders.

## 10. Incidents, Announcements, Attendance & Admin Activity
- `GET /incidents` *(Admin, Driver)* — List incidents.
- `POST /incidents` *(Driver)* — Report breakdown/traffic/accident/medical/obstruction; notifies all admins immediately via Socket.IO & Notifications.
- `PATCH /incidents/:id` *(Admin)* — Acknowledge/resolve incident & optionally publish student alert.
- `GET /announcements` — List published announcements filtered for user's role/route.
- `POST /announcements` *(Admin)* — Create & publish announcement + dispatch notifications.
- `PUT /announcements/:id` *(Admin)* — Update or archive announcement.
- `GET /announcements/notifications/me` — User's notifications + unread count.
- `PATCH /announcements/notifications/:id/read` — Mark one or `all` notifications read.
- `GET /admin/overview` *(Admin)* — Live database metrics & recent bus activity.
- `GET /admin/bus-activity` *(Admin)* — Recent GPS sharing sessions formatted in `Asia/Kolkata` (12-hour AM/PM) ordered newest-first (`Running`, `Stopped`, `Offline`).
- `GET /admin/reports` *(Admin)* — Trip, utilization, delay & incident reports (`?startDate=...&endDate=...&format=csv&type=trips|incidents`).

## Socket.IO Events (Authenticated via `auth: { token }`, checking `deletedAt` & `tokenVersion`)
- Client emits: `tracking:subscribe` (`{ busId, routeId }`), `tracking:unsubscribe`
- Server emits to authorized rooms (`role:admin`, `bus:<id>`, `route:<id>`, `user:<id>`):
  - `bus:location`
  - `bus:activity` *(Admin only — live GPS session Running/Stopped/Offline updates)*
  - `trip:started`, `trip:updated`, `trip:ended`
  - `driver:replacement-updated`, `driver:deleted`
  - `busfee:updated`
  - `incident:new`
  - `announcement:new`
