import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import { User } from '../models/User.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { Trip } from '../models/Trip.js';
import { Location } from '../models/Location.js';
import { GpsSession } from '../models/GpsSession.js';
import {
  ensureLocationTtlIndex,
  cleanupExpiredTripCoordinates,
  isValidGpsFix,
  shouldPersistLocationFix,
} from '../services/gpsRetentionService.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/kec_campusbus_ttl_test';
const ISOLATED_TTL_COLLECTION = 'locations_ttl_60s_probe';

describe('24-Hour GPS Data Retention & MongoDB TTL System', () => {
  let driver;
  let admin;
  let student;
  let bus;
  let route;
  let activeTrip;
  let oldCompletedTrip;
  let recentCompletedTrip;
  let driverToken;
  let adminToken;
  let gpsSession;

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_URI);
    await mongoose.connection.dropDatabase();

    // Create sample users
    admin = await User.create({
      name: 'TTL Test Admin',
      email: 'ttl-admin@kongu.edu',
      passwordHash: '$2b$10$abcdefghijklmnopqrstuvwx12345678901234567890123456789',
      role: 'admin',
      isActive: true,
      approvalStatus: 'approved',
    });

    driver = await User.create({
      name: 'TTL Test Driver',
      email: 'ttl-driver@kongu.edu',
      driverId: 'DRV-TTL-01',
      phone: '9876543210',
      passwordHash: '$2b$10$abcdefghijklmnopqrstuvwx12345678901234567890123456789',
      role: 'driver',
      isActive: true,
      approvalStatus: 'approved',
    });

    route = await Route.create({
      routeCode: 'KEC-TTL-01',
      routeName: 'Perundurai to KEC (TTL Test)',
      origin: 'Perundurai',
      destination: 'Kongu Engineering College',
      stops: [
        { name: 'Perundurai', order: 0, latitude: 11.275, longitude: 77.583, morningTime: '08:00 AM', eveningTime: '05:00 PM' },
        { name: 'KEC', order: 1, latitude: 11.2742, longitude: 77.607, morningTime: '08:20 AM', eveningTime: '04:40 PM' },
      ],
    });

    bus = await Bus.create({
      busNumber: 'KEC-TTL-66',
      registrationNumber: 'TN33TTL0066',
      capacity: 50,
      assignedDriver: driver._id,
      assignedRoute: route._id,
      isActive: true,
      isDemoData: false,
    });

    student = await User.create({
      name: 'TTL Test Student',
      email: 'ttl-student@kongu.edu',
      rollNumber: '26MCR999',
      department: 'MCA',
      year: '1',
      passwordHash: '$2b$10$abcdefghijklmnopqrstuvwx12345678901234567890123456789',
      role: 'student',
      isActive: true,
      approvalStatus: 'approved',
      assignedBus: bus._id,
      assignedRoute: route._id,
    });

    await User.findByIdAndUpdate(driver._id, {
      assignedBus: bus._id,
      assignedRoute: route._id,
    });

    const now = new Date();
    const twentyFiveHoursAgo = new Date(now.getTime() - 25 * 60 * 60 * 1000);
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);

    activeTrip = await Trip.create({
      bus: bus._id,
      route: route._id,
      driver: driver._id,
      shift: 'morning',
      status: 'active',
      startedAt: now,
      lastLatitude: 11.275,
      lastLongitude: 77.583,
      lastSpeedKmh: 30,
      lastAccuracyMeters: 10,
      lastLocationAt: now,
    });

    oldCompletedTrip = await Trip.create({
      bus: bus._id,
      route: route._id,
      driver: driver._id,
      shift: 'morning',
      status: 'completed',
      startedAt: new Date(twentyFiveHoursAgo.getTime() - 60 * 60 * 1000),
      endedAt: twentyFiveHoursAgo,
      lastLatitude: 11.2742,
      lastLongitude: 77.607,
      lastSpeedKmh: 0,
      lastAccuracyMeters: 12,
      lastLocationAt: twentyFiveHoursAgo,
    });

    recentCompletedTrip = await Trip.create({
      bus: bus._id,
      route: route._id,
      driver: driver._id,
      shift: 'evening',
      status: 'completed',
      startedAt: new Date(twoHoursAgo.getTime() - 30 * 60 * 1000),
      endedAt: twoHoursAgo,
      lastLatitude: 11.2745,
      lastLongitude: 77.601,
      lastSpeedKmh: 0,
      lastAccuracyMeters: 8,
      lastLocationAt: twoHoursAgo,
    });

    gpsSession = await GpsSession.create({
      sessionId: 'ttl-test-session-1',
      trip: oldCompletedTrip._id,
      bus: bus._id,
      busNumber: bus.busNumber,
      driver: driver._id,
      driverName: driver.name,
      route: route._id,
      routeName: route.routeName,
      shift: 'morning',
      dateIST: '2026-12-24',
      gpsOnAt: new Date(twentyFiveHoursAgo.getTime() - 50 * 60 * 1000),
      gpsOffAt: twentyFiveHoursAgo,
      lastUpdateAt: twentyFiveHoursAgo,
      lastActivityAt: twentyFiveHoursAgo,
      isClosed: true,
      closedReason: 'stopped',
    });

    // Sign JWT tokens directly using the app's configured secret
    const { default: jwt } = await import('jsonwebtoken');
    const { env } = await import('../config/env.js');
    driverToken = jwt.sign(
      { sub: String(driver._id), role: 'driver', tokenVersion: 0 },
      env.jwtSecret,
      { expiresIn: '1h' }
    );
    adminToken = jwt.sign(
      { sub: String(admin._id), role: 'admin', tokenVersion: 0 },
      env.jwtSecret,
      { expiresIn: '1h' }
    );
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('defines a single-field 24-hour TTL index on Location.timestamp and keeps compound indexes non-TTL', () => {
    const indexes = Location.schema.indexes();
    const ttlIndexes = indexes.filter(([, opts]) => opts && opts.expireAfterSeconds !== undefined);
    expect(ttlIndexes).toHaveLength(1);
    expect(ttlIndexes[0][0]).toEqual({ timestamp: 1 });
    expect(ttlIndexes[0][1].expireAfterSeconds).toBe(86400);
    expect(Location.schema.path('timestamp').instance).toBe('Date');
    expect(Location.schema.path('timestamp').isRequired).toBe(true);
  });

  it('safely migrates a conflicting non-TTL timestamp index to a 24-hour TTL index and is idempotent', async () => {
    const col = mongoose.connection.db.collection('locations');
    // Clean any existing indexes except _id
    try {
      await col.dropIndexes();
    } catch {
      // collection may not exist yet
    }
    await col.createIndex({ timestamp: 1 }, { name: 'timestamp_1' });

    const migrated = await ensureLocationTtlIndex(mongoose.connection, 86400, 'locations');
    expect(migrated.action).toBe('migrated');
    expect(migrated.expireAfterSeconds).toBe(86400);

    const unchanged = await ensureLocationTtlIndex(mongoose.connection, 86400, 'locations');
    expect(unchanged.action).toBe('unchanged');
    expect(unchanged.expireAfterSeconds).toBe(86400);
  });

  it('excludes GPS records older than 24 hours from API history immediately', async () => {
    const oldTime = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const recentTime = new Date(Date.now() - 5 * 60 * 1000);

    await Location.create([
      {
        bus: bus._id,
        trip: activeTrip._id,
        driver: driver._id,
        latitude: 11.275,
        longitude: 77.583,
        timestamp: oldTime,
      },
      {
        bus: bus._id,
        trip: activeTrip._id,
        driver: driver._id,
        latitude: 11.2748,
        longitude: 77.59,
        timestamp: recentTime,
      },
    ]);

    const res = await request(app)
      .get(`/api/tracking/history/${activeTrip._id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.locations).toHaveLength(1);
    expect(res.body.locations[0].longitude).toBeCloseTo(77.59, 4);
  });

  it('validates GPS accuracy/coordinates and throttles duplicate/stationary history writes', async () => {
    expect(isValidGpsFix({ latitude: 95, longitude: 77 }).valid).toBe(false);
    expect(isValidGpsFix({ latitude: 11.2, longitude: 77.6, accuracy: 9999, maxAccuracyMeters: 500 }).valid).toBe(false);
    expect(isValidGpsFix({ latitude: 11.2, longitude: 77.6, accuracy: 12, maxAccuracyMeters: 500 }).valid).toBe(true);

    const baseTime = new Date();
    expect(
      shouldPersistLocationFix({
        prevLat: 11.275,
        prevLng: 77.583,
        prevAt: baseTime,
        nextLat: 11.275,
        nextLng: 77.583,
        now: new Date(baseTime.getTime() + 2000),
        intervalSeconds: 10,
      })
    ).toBe(false);

    expect(
      shouldPersistLocationFix({
        prevLat: 11.275,
        prevLng: 77.583,
        prevAt: baseTime,
        nextLat: 11.275,
        nextLng: 77.583,
        now: new Date(baseTime.getTime() + 2000),
        intervalSeconds: 10,
        hasStopEvent: true,
      })
    ).toBe(true);

    // First fix hits Stop 0 (Perundurai), so stop-event priority MUST persist it
    const firstFixRes = await request(app)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        tripId: String(activeTrip._id),
        busId: String(bus._id),
        latitude: 11.275,
        longitude: 77.583,
        accuracy: 10,
        speed: 0,
      });
    expect(firstFixRes.status).toBe(201);
    expect(firstFixRes.body.locationPersisted).toBe(true);

    // Immediate duplicate stationary fix with no new stop event MUST be throttled
    const beforeCount = await Location.countDocuments({ trip: activeTrip._id });
    const res = await request(app)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        tripId: String(activeTrip._id),
        busId: String(bus._id),
        latitude: 11.275,
        longitude: 77.583,
        accuracy: 10,
        speed: 0,
      });

    expect(res.status).toBe(201);
    expect(res.body.locationPersisted).toBe(false);
    const afterCount = await Location.countDocuments({ trip: activeTrip._id });
    expect(afterCount).toBe(beforeCount);

    // Reject poor accuracy fix
    const badRes = await request(app)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        tripId: String(activeTrip._id),
        busId: String(bus._id),
        latitude: 11.275,
        longitude: 77.583,
        accuracy: 1500,
      });
    expect(badRes.status).toBe(400);
  });

  it('clears expired coordinate snapshots on completed trips while preserving all other records', async () => {
    const cleanup = await cleanupExpiredTripCoordinates(86400);
    expect(cleanup.modifiedCount).toBe(1);

    const oldReloaded = await Trip.findById(oldCompletedTrip._id);
    expect(oldReloaded).not.toBeNull();
    expect(oldReloaded.status).toBe('completed');
    expect(oldReloaded.lastLatitude).toBeNull();
    expect(oldReloaded.lastLongitude).toBeNull();
    expect(oldReloaded.lastLocationAt).toBeNull();
    expect(oldReloaded.startedAt).not.toBeNull();
    expect(oldReloaded.endedAt).not.toBeNull();

    const recentReloaded = await Trip.findById(recentCompletedTrip._id);
    expect(recentReloaded.lastLatitude).toBeCloseTo(11.2745, 4);

    const activeReloaded = await Trip.findById(activeTrip._id);
    expect(activeReloaded.lastLatitude).toBeCloseTo(11.275, 4);

    // Preserved collections
    expect(await User.findById(student._id)).not.toBeNull();
    expect(await User.findById(driver._id)).not.toBeNull();
    expect(await Bus.findById(bus._id)).not.toBeNull();
    expect(await Route.findById(route._id)).not.toBeNull();
    const sessionReloaded = await GpsSession.findById(gpsSession._id);
    expect(sessionReloaded).not.toBeNull();
    expect(sessionReloaded.gpsOnAt).not.toBeNull();
    expect(sessionReloaded.gpsOffAt).not.toBeNull();
  });

  it(
    'automatically deletes expired GPS documents via MongoDB native 60s TTL monitor on an isolated collection while keeping new records',
    async () => {
      const col = mongoose.connection.db.collection(ISOLATED_TTL_COLLECTION);
      await ensureLocationTtlIndex(mongoose.connection, 60, ISOLATED_TTL_COLLECTION);

      const expiredTs = new Date(Date.now() - 120 * 1000);
      const freshTs = new Date();

      await col.insertMany([
        { label: 'expired-probe', timestamp: expiredTs, latitude: 11.275, longitude: 77.583 },
        { label: 'fresh-probe', timestamp: freshTs, latitude: 11.2742, longitude: 77.607 },
      ]);

      // Confirm both saved initially
      expect(await col.countDocuments()).toBe(2);

      // Poll up to 80s for MongoDB's background TTL monitor (runs roughly every 60s)
      let expiredRemaining = 1;
      const deadline = Date.now() + 80_000;
      while (Date.now() < deadline) {
        expiredRemaining = await col.countDocuments({ label: 'expired-probe' });
        if (expiredRemaining === 0) break;
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }

      expect(expiredRemaining).toBe(0);
      expect(await col.countDocuments({ label: 'fresh-probe' })).toBe(1);
    },
    95_000
  );
});
