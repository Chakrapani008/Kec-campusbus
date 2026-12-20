# Kongu Engineering CampusBus — KEC Transport Management & Live Tracking

A full-stack **MERN** campus bus tracking and transport management platform built exclusively for **Kongu Engineering College (KEC), Perundurai, Erode, Tamil Nadu**, featuring a Neo-Brutalist UI design system, role-based portals (**Student**, **Driver**, **Admin**), and real-time GPS streaming via **Socket.IO** and **Leaflet**.

---

## Features Overview

- **Role Selection Homepage (`/`):** Neo-Brutalist three-card portal (`Student`, `Driver`, `Admin`), original cartoon SVG illustrations, tilted labels, and persistent Light/Dark mode toggle.
- **Three Exclusive Roles:**
  - **Student:** Self-registration (pending admin approval), roll-number/email login, assigned bus overview, **Driver Details** card with `tel:` call button, **Bus Fee Receipt** viewer/PDF download/print, live Leaflet bus tracking, route & stop timelines, morning/evening schedules, announcements, read/unread notifications, late-bus attendance requests, and password management.
  - **Driver:** Admin-provisioned account, mobile-first trip start/end controls, **Temporary Replacement** assignment support, real-time `navigator.geolocation.watchPosition()` GPS sharing (with confirmed GPS stop & session tracking), stop arrival confirmation, trip condition updates, and emergency incident reporting.
  - **Admin:** Live fleet map across all KEC buses, **Recent Bus Activity** live GPS session table (IST 12h), **Bus Fee Management** (instalments, uploads, PDF generation), **Temporary Driver Replacements** & mid-trip handovers, **Safe Driver Deletion** (`deletedAt` logical delete + session revocation), bus CRUD & assignments, route & ordered stop builder, driver onboarding & trip history, student approval & bus assignment, schedule/trip management, emergency incident resolution, announcements, and CSV report exports.
- **Demonstration Data Notice:** Sample routes (*Gobichettipalayam, Erode, Bhavani, Tiruppur, Perundurai → KEC*) and demo buses (`KEC-DEMO-01` to `KEC-DEMO-05`) are flagged `isDemoData: true` and can be replaced with official KEC transport records in the Admin dashboard.

---

## Windows PowerShell Local Setup

### Prerequisites
- **Node.js** v20+ (tested on Node v26.2.0)
- **MongoDB** Community Server (running locally on `127.0.0.1:27017`) or a **MongoDB Atlas** connection URI

### 1. Backend Setup
```powershell
cd C:\kec-campusbus\backend
npm install
Copy-Item .env.example .env -ErrorAction SilentlyContinue
# Edit .env if using MongoDB Atlas or custom JWT_SECRET
npm run init-admin
npm run seed
npm run dev
```

### 2. Frontend Setup (New PowerShell Terminal)
```powershell
cd C:\kec-campusbus\frontend
npm install
Copy-Item .env.example .env -ErrorAction SilentlyContinue
npm run dev
```

Open `http://localhost:5173` in your browser.

### Demonstration Credentials (from `npm run seed`)
- **Admin:** `admin@kongu.edu` / `KecAdmin@2026`
- **Student (Approved):** `arjun.22csr015@kongu.edu` (or `22CSR015`) / `Student@123`
- **Driver:** `driver2@kongu.edu` (or `KEC-DRV-02`) / `Driver@123`

---

## Running Automated Tests

### Backend API & Socket.IO Integration Tests
```powershell
cd C:\kec-campusbus\backend
npm test
```

### Frontend TypeScript & Production Build Verification
```powershell
cd C:\kec-campusbus\frontend
npm run build
```

---

## Live GPS & Mobile Browser Notes
1. **HTTPS Required:** Modern mobile browsers (Chrome/Safari) restrict `navigator.geolocation` to `https://` origins (or `http://localhost` during local development). Deploy the frontend on HTTPS (e.g., Vercel) and backend on HTTPS (e.g., Render) for mobile GPS field testing.
2. **Background Tracking Limitation:** Mobile operating systems throttle or suspend JavaScript geolocation listeners when the browser tab is backgrounded or the phone screen locks. Keep the Driver Trip tab open on a dashboard phone mount while operating, or wrap as a native/Capacitor background service for unattended lock-screen tracking.
3. **Honest ETA:** If GPS speed is missing (`<= 2 km/h`) or coordinates are stale (`> 2 minutes`), the system displays **`ETA unavailable`** rather than fabricating fake values.

---

## Production Deployment Guide

### 1. MongoDB Atlas (Database)
1. Create a free M0 cluster on MongoDB Atlas.
2. Add your Render backend outbound IPs (or `0.0.0.0/0` restricted with strong DB user credentials).
3. Copy the SRV connection string (`mongodb+srv://...`) into Render's `MONGODB_URI`.

### 2. Render (Express.js + Socket.IO Backend)
1. Create a **Web Service** pointing to `kec-campusbus/backend`.
2. **Build Command:** `npm install`
3. **Start Command:** `npm start`
4. **Environment Variables:**
   - `NODE_ENV=production`
   - `MONGODB_URI=<your_atlas_uri>`
   - `JWT_SECRET=<strong_random_64_char_secret>`
   - `CLIENT_ORIGIN=https://<your-vercel-app>.vercel.app`
   - `ADMIN_EMAIL=admin@kongu.edu`
   - `ADMIN_PASSWORD=<strong_admin_password>`
5. Run `npm run init-admin` once from the Render Shell to create the initial administrator account.

### 3. Vercel (React + Vite Frontend)
1. Import the repository and set **Root Directory** to `frontend`.
2. **Framework Preset:** Vite (`npm run build`, output `dist`).
3. **Environment Variables:**
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
4. Add a `vercel.json` rewrite if needed so React Router client paths (`/login/student`, `/student`, etc.) resolve to `/index.html`.

---

## Six Feature Updates — Architecture, Collections, SMTP & Migration Notes

### 1. New & Updated MongoDB Collections and Indexes
- **`busFeeReceipts`** (`backend/models/BusFeeReceipt.js`):
  - Stores verified payment instalments (`payments`), uploaded official receipt metadata (`uploadedReceipt`), computed `amountPaid`, `remainingBalance`, and `paymentStatus` (`Paid`, `Partially Paid`, `Pending`).
  - Indexes: `{ receiptNumber: 1 }` (unique), `{ student: 1, academicYear: 1 }`, `{ academicYear: 1, paymentStatus: 1 }`, `{ rollNumber: 1, academicYear: 1 }`.
- **`driverReplacements`** (`backend/models/DriverReplacement.js`):
  - Stores temporary driver assignments by IST (`Asia/Kolkata`) date range (`startDate`, `endDate`) and `shift` (`morning`, `evening`, `full_day`) with statuses `Scheduled`, `Active`, `Completed`, `Cancelled`.
  - Indexes: `{ busId: 1, startDate: 1, endDate: 1, shift: 1, status: 1 }`, `{ replacementDriverId: 1, startDate: 1, endDate: 1, shift: 1, status: 1 }`.
- **`gpsSessions`** (`backend/models/GpsSession.js`):
  - Stores one document per GPS sharing session with immutable display snapshots (`busNumber`, `driverName`, `routeName`), UTC timestamps (`gpsOnAt`, `gpsOffAt`, `lastUpdateAt`, `lastActivityAt`), `isClosed`, and `closedReason`.
  - Indexes: `{ sessionId: 1 }` (unique), `{ trip: 1, driver: 1 }` (unique partial index where `isClosed: false`), `{ lastActivityAt: -1, gpsOnAt: -1 }`.
- **Existing Collection Updates (Non-Destructive):**
  - `users`: `profilePhotoUrl`, `boardingPoint`, `tokenVersion` (default `0`), `deletedAt` (default `null`, indexed).
  - `buses`: `requiresDriverAssignment` (default `false`, indexed).
  - `trips`: `replacement`, `handovers` array.

### 2. Non-Destructive Migration Steps
- No destructive migration or re-seeding is required for existing production databases.
- Existing `User` documents without `tokenVersion` or `deletedAt` behave as `tokenVersion: 0` and `deletedAt: null`.
- Existing `Bus` documents default to `requiresDriverAssignment: false`.
- Mongoose automatically builds the new collection indexes on startup (`connectDatabase()`).
- Private uploaded fee receipts are stored outside static web roots in `backend/uploads/fee-receipts/` and served only after JWT + role/ownership verification.

### 3. SMTP Email Configuration (Forgot Password)
Add these variables to `backend/.env` (see `backend/.env.example`):
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
EMAIL_FROM=your-email@gmail.com
FRONTEND_URL=http://localhost:5173
```
- For Gmail, enable 2-Step Verification and generate a 16-character **App Password** for `SMTP_PASS`.
- Optional GPS staleness threshold override: `GPS_STALE_MS=120000` (defaults to `120000` ms / 2 minutes).

### 4. Windows PowerShell Commands to Run & Test
```powershell
# Backend dependencies (multer, nodemailer, pdfkit already listed in package.json)
cd E:\kec-campusbus\backend
npm install
npm test

# Start backend server (without reseeding production DB)
npm run dev

# Frontend build & dev server (new PowerShell window)
cd E:\kec-campusbus\frontend
npm install
npm run build
npm run dev
```
