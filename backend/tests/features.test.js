import http from 'http';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { io as ioClient } from 'socket.io-client';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import app from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { initSocketServer, getIo } from '../sockets/socketHandler.js';
import { env } from '../config/env.js';
import { setEmailTransporterOverride } from '../services/emailService.js';
import { sweepStaleGpsSessions } from '../services/gpsSessionService.js';
import { toIstDateString } from '../utils/timeUtils.js';
import { User } from '../models/User.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { Schedule } from '../models/Schedule.js';
import { Trip } from '../models/Trip.js';
import { Location } from '../models/Location.js';
import { Incident } from '../models/Incident.js';
import { AttendanceRequest } from '../models/AttendanceRequest.js';
import { Announcement } from '../models/Announcement.js';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { DriverReplacement } from '../models/DriverReplacement.js';
import { GpsSession } from '../models/GpsSession.js';

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/kec_campusbus_test';

let server;
let baseUrl;
let adminToken;
let student1Token;
let student2Token;
let driverAToken;
let driverBToken;
let driverCToken;

let routeId;
let bus1Id;
let bus2Id;
let student1Id;
let student2Id;
let driverAId;
let driverBId;
let driverCId;

let verifyCount = 0;
const sentEmails = [];
let shouldFailEmail = false;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await connectDatabase(TEST_DB_URI);
  await Promise.all([
    User.deleteMany({}),
    Bus.deleteMany({}),
    Route.deleteMany({}),
    Schedule.deleteMany({}),
    Trip.deleteMany({}),
    Location.deleteMany({}),
    Incident.deleteMany({}),
    AttendanceRequest.deleteMany({}),
    Announcement.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
    DriverReplacement.deleteMany({}),
    GpsSession.deleteMany({}),
  ]);

  setEmailTransporterOverride({
    verify: async () => {
      verifyCount += 1;
      if (shouldFailEmail) {
        throw new Error('Simulated SMTP connection failure');
      }
      return true;
    },
    sendMail: async (mailOptions) => {
      if (shouldFailEmail) {
        throw new Error('Simulated SMTP connection failure');
      }
      sentEmails.push(mailOptions);
      return { messageId: `mock-${sentEmails.length}`, accepted: [mailOptions.to] };
    },
  });

  const adminHash = await bcrypt.hash('AdminFeat@123', 10);
  await User.create({
    name: 'Feature Admin',
    email: 'admin.feat@kongu.edu',
    passwordHash: adminHash,
    role: 'admin',
    approvalStatus: 'approved',
  });

  server = http.createServer(app);
  initSocketServer(server);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const adminLogin = await request(baseUrl)
    .post('/api/auth/login/admin')
    .send({ email: 'admin.feat@kongu.edu', password: 'AdminFeat@123' });
  adminToken = adminLogin.body.token;

  const routeRes = await request(baseUrl)
    .post('/api/routes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      routeCode: 'KEC-F01',
      routeName: 'Gobichettipalayam to KEC',
      origin: 'Gobichettipalayam',
      distanceKm: 36,
      estimatedDurationMin: 55,
      stops: [
        { name: 'Gobi Stand', order: 0, latitude: 11.4547, longitude: 77.4422 },
        { name: 'KEC Main Gate', order: 1, latitude: 11.2742, longitude: 77.607 },
      ],
    });
  routeId = routeRes.body.route._id;

  const createDriver = async (payload) => {
    const res = await request(baseUrl)
      .post('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    return res.body.driver;
  };

  const dA = await createDriver({
    name: 'Murugan',
    email: 'murugan.drv@kongu.edu',
    driverId: 'KEC-DRV-A1',
    phone: '+91 9842700001',
    licenseNumber: 'TN33DRV0001',
    password: 'Driver@123',
  });
  driverAId = dA._id;

  const dB = await createDriver({
    name: 'Mr. Kumar',
    email: 'kumar.drv@kongu.edu',
    driverId: 'KEC-DRV-B2',
    phone: '+91 9842700002',
    licenseNumber: 'TN33DRV0002',
    password: 'Driver@123',
  });
  driverBId = dB._id;

  const dC = await createDriver({
    name: 'Senthil',
    email: 'senthil.drv@kongu.edu',
    driverId: 'KEC-DRV-C3',
    phone: '+91 9842700003',
    licenseNumber: 'TN33DRV0003',
    password: 'Driver@123',
  });
  driverCId = dC._id;

  const bus1Res = await request(baseUrl)
    .post('/api/buses')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      busNumber: 'KEC-01',
      registrationNumber: 'TN 33 KEC 0101',
      capacity: 52,
      assignedDriver: driverAId,
      assignedRoute: routeId,
    });
  bus1Id = bus1Res.body.bus._id;

  const bus2Res = await request(baseUrl)
    .post('/api/buses')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      busNumber: 'KEC-02',
      registrationNumber: 'TN 33 KEC 0202',
      capacity: 52,
      assignedDriver: driverCId,
      assignedRoute: routeId,
    });
  bus2Id = bus2Res.body.bus._id;

  const reg1 = await request(baseUrl).post('/api/auth/register/student').send({
    name: 'Arjun K',
    rollNumber: '22CSR001',
    department: 'CSE',
    year: 3,
    email: 'arjun.f1@kongu.edu',
    password: 'Password@123',
  });
  student1Id = reg1.body.user._id;

  const reg2 = await request(baseUrl).post('/api/auth/register/student').send({
    name: 'Divya M',
    rollNumber: '22ECE002',
    department: 'ECE',
    year: 2,
    email: 'divya.f2@kongu.edu',
    password: 'Password@123',
  });
  student2Id = reg2.body.user._id;

  await Promise.all([
    request(baseUrl)
      .patch(`/api/students/${student1Id}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'approved' }),
    request(baseUrl)
      .patch(`/api/students/${student2Id}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'approved' }),
  ]);

  await request(baseUrl)
    .patch(`/api/students/${student1Id}/assign`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ assignedBus: bus1Id, assignedRoute: routeId });

  await request(baseUrl)
    .patch(`/api/students/${student2Id}/assign`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ assignedBus: bus2Id, assignedRoute: routeId });

  const [s1Login, s2Login, dALogin, dBLogin, dCLogin] = await Promise.all([
    request(baseUrl)
      .post('/api/auth/login/student')
      .send({ identifier: '22CSR001', password: 'Password@123' }),
    request(baseUrl)
      .post('/api/auth/login/student')
      .send({ identifier: '22ECE002', password: 'Password@123' }),
    request(baseUrl)
      .post('/api/auth/login/driver')
      .send({ identifier: 'KEC-DRV-A1', password: 'Driver@123' }),
    request(baseUrl)
      .post('/api/auth/login/driver')
      .send({ identifier: 'KEC-DRV-B2', password: 'Driver@123' }),
    request(baseUrl)
      .post('/api/auth/login/driver')
      .send({ identifier: 'KEC-DRV-C3', password: 'Driver@123' }),
  ]);

  student1Token = s1Login.body.token;
  student2Token = s2Login.body.token;
  driverAToken = dALogin.body.token;
  driverBToken = dBLogin.body.token;
  driverCToken = dCLogin.body.token;
});

afterAll(async () => {
  setEmailTransporterOverride(null);
  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
});

describe('Removal of Demo GPS Simulator & Demo Data Filtering', () => {
  it('returns 404 for /api/tracking/simulate-demo and excludes isDemoData buses/routes and isSimulated trips from live tracking', async () => {
    const simRes = await request(baseUrl)
      .post('/api/tracking/simulate-demo')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ busId: bus1Id });
    expect(simRes.status).toBe(404);

    // Insert isolated demo bus, demo route, and simulated trip -> must be excluded from live fleet snapshot
    const demoRoute = await Route.create({
      routeCode: 'KEC-DEMO-R99',
      routeName: 'Demo Route (Hidden)',
      origin: 'Demo',
      isDemoData: true,
      isActive: true,
      stops: [],
    });
    const demoBus = await Bus.create({
      busNumber: 'KEC-DEMO-99',
      registrationNumber: 'TN 33 DEMO 9999',
      capacity: 40,
      assignedRoute: demoRoute._id,
      isActive: true,
      isDemoData: true,
    });
    await Trip.create({
      bus: demoBus._id,
      route: demoRoute._id,
      driver: driverAId,
      shift: 'morning',
      status: 'active',
      isSimulated: true,
      lastLatitude: 11.2742,
      lastLongitude: 77.607,
      lastLocationAt: new Date(),
    });

    const liveRes = await request(baseUrl)
      .get('/api/tracking/live')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.fleet.some((item) => item.bus.busNumber === 'KEC-DEMO-99')).toBe(false);
    expect(liveRes.body.fleet.some((item) => item.bus.busNumber === 'KEC-01')).toBe(true);

    // Cleanup only the temporary test demo docs
    await Promise.all([
      Trip.deleteMany({ bus: demoBus._id }),
      Bus.deleteOne({ _id: demoBus._id }),
      Route.deleteOne({ _id: demoRoute._id }),
    ]);
  });
});

describe('Removal of Bus Fee Module & Student Bus/Route Access Restrictions', () => {
  it('confirms bus-fee endpoints are completely removed (404)', async () => {
    const adminFeeRes = await request(baseUrl)
      .get('/api/bus-fees')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminFeeRes.status).toBe(404);

    const stuFeeRes = await request(baseUrl)
      .get('/api/bus-fees/my-receipts')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(stuFeeRes.status).toBe(404);
  });

  it('restricts each student strictly to their assigned bus, route, schedules, attendance, and Socket.IO room, and updates on reassignment', async () => {
    // Create a second distinct route KEC-R55 & assign Bus 2 to it
    const route2Res = await request(baseUrl)
      .post('/api/routes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        routeCode: 'KEC-R55',
        routeName: 'Erode to KEC',
        origin: 'Erode',
        distanceKm: 20,
        estimatedDurationMin: 35,
        stops: [
          { name: 'Erode Bus Stand', order: 0, latitude: 11.341, longitude: 77.7172 },
          { name: 'KEC Main Gate', order: 1, latitude: 11.2742, longitude: 77.607 },
        ],
      });
    const route2Id = route2Res.body.route._id;

    await request(baseUrl)
      .put(`/api/buses/${bus2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedRoute: route2Id });

    await request(baseUrl)
      .patch(`/api/students/${student2Id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedBus: bus2Id, assignedRoute: route2Id });

    // Create schedules on both buses
    await Promise.all([
      request(baseUrl)
        .post('/api/schedules')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          route: routeId,
          bus: bus1Id,
          driver: driverAId,
          shift: 'morning',
          departureTime: '07:20 AM',
          arrivalTime: '08:20 AM',
        }),
      request(baseUrl)
        .post('/api/schedules')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          route: route2Id,
          bus: bus2Id,
          driver: driverCId,
          shift: 'morning',
          departureTime: '07:45 AM',
          arrivalTime: '08:20 AM',
        }),
    ]);

    // Student 1 sees ONLY Bus 1 & Route 1
    const [s1Live, s1Buses, s1Routes, s1Sched] = await Promise.all([
      request(baseUrl).get('/api/tracking/live').set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl).get('/api/buses').set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl).get('/api/routes').set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl).get('/api/schedules').set('Authorization', `Bearer ${student1Token}`),
    ]);

    expect(s1Live.body.fleet.length).toBe(1);
    expect(s1Live.body.fleet[0].bus._id).toBe(bus1Id);
    expect(s1Buses.body.buses.length).toBe(1);
    expect(s1Buses.body.buses[0]._id).toBe(bus1Id);
    expect(s1Routes.body.routes.length).toBe(1);
    expect(s1Routes.body.routes[0]._id).toBe(routeId);
    expect(s1Sched.body.schedules.length).toBe(1);
    expect(s1Sched.body.schedules[0].bus._id).toBe(bus1Id);

    // Student 1 cannot query Bus 2 or Route 2 by URL / query param / attendance
    const [forbidLive, forbidBus, forbidRoute, forbidSched, forbidAtt] = await Promise.all([
      request(baseUrl)
        .get(`/api/tracking/live?busId=${bus2Id}`)
        .set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl).get(`/api/buses/${bus2Id}`).set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl)
        .get(`/api/routes/${route2Id}`)
        .set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl)
        .get(`/api/schedules?routeId=${route2Id}`)
        .set('Authorization', `Bearer ${student1Token}`),
      request(baseUrl)
        .post('/api/attendance')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          busId: bus2Id,
          attendanceDate: '2026-12-25',
          shift: 'morning',
          reasonCategory: 'bus_late',
          description: 'Attempting attendance for unassigned bus',
        }),
    ]);

    expect(forbidLive.status).toBe(403);
    expect(forbidBus.status).toBe(403);
    expect(forbidRoute.status).toBe(403);
    expect(forbidSched.status).toBe(403);
    expect(forbidAtt.status).toBe(403);

    // Admin still sees all buses & routes
    const [admBuses, admRoutes] = await Promise.all([
      request(baseUrl).get('/api/buses').set('Authorization', `Bearer ${adminToken}`),
      request(baseUrl).get('/api/routes').set('Authorization', `Bearer ${adminToken}`),
    ]);
    expect(admBuses.body.buses.length).toBe(2);
    expect(admRoutes.body.routes.length).toBe(2);

    // Unassigned student sees empty lists and cannot submit attendance
    const regUnassigned = await request(baseUrl).post('/api/auth/register/student').send({
      name: 'Unassigned Student',
      rollNumber: '22IT099',
      department: 'IT',
      year: 2,
      email: 'unassigned@kongu.edu',
      password: 'Password@123',
    });
    const unassignedId = regUnassigned.body.user._id;
    await request(baseUrl)
      .patch(`/api/students/${unassignedId}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'approved' });
    const unLogin = await request(baseUrl)
      .post('/api/auth/login/student')
      .send({ identifier: '22IT099', password: 'Password@123' });
    const unToken = unLogin.body.token;

    const [unLive, unRoutes, unSched, unAtt] = await Promise.all([
      request(baseUrl).get('/api/tracking/live').set('Authorization', `Bearer ${unToken}`),
      request(baseUrl).get('/api/routes').set('Authorization', `Bearer ${unToken}`),
      request(baseUrl).get('/api/schedules').set('Authorization', `Bearer ${unToken}`),
      request(baseUrl)
        .post('/api/attendance')
        .set('Authorization', `Bearer ${unToken}`)
        .send({
          attendanceDate: '2026-12-25',
          shift: 'morning',
          reasonCategory: 'bus_late',
          description: 'No bus assigned test',
        }),
    ]);
    expect(unLive.body.fleet.length).toBe(0);
    expect(unRoutes.body.routes.length).toBe(0);
    expect(unSched.body.schedules.length).toBe(0);
    expect(unAtt.status).toBe(400);

    // Socket.IO rejects unauthorized bus subscription for Student 1 & updates rooms on reassignment
    const s1Socket = ioClient(baseUrl, {
      auth: { token: student1Token },
      transports: ['websocket'],
    });
    await new Promise((resolve, reject) => {
      s1Socket.on('connect', resolve);
      s1Socket.on('connect_error', reject);
    });

    const subRejected = await new Promise((resolve) => {
      s1Socket.emit('tracking:subscribe', { busId: bus2Id }, (ack) => resolve(ack));
    });
    expect(subRejected.ok).toBe(false);

    const assignmentUpdatePromise = new Promise((resolve) => {
      s1Socket.once('student:assignment-updated', (payload) => resolve(payload));
    });

    // Reassign Student 1 temporarily to Bus 2 -> verify Socket.IO push, then restore to Bus 1
    await request(baseUrl)
      .patch(`/api/students/${student1Id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedBus: bus2Id, assignedRoute: route2Id });

    const pushed = await assignmentUpdatePromise;
    expect(pushed.assignedBus).toBe(bus2Id);

    const s1AfterReassign = await request(baseUrl)
      .get('/api/tracking/live')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(s1AfterReassign.body.fleet[0].bus._id).toBe(bus2Id);

    // Restore Student 1 back to Bus 1 / Route 1 for subsequent tests
    await request(baseUrl)
      .patch(`/api/students/${student1Id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedBus: bus1Id, assignedRoute: routeId });
    await request(baseUrl)
      .put(`/api/buses/${bus2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedRoute: routeId });
    await request(baseUrl)
      .patch(`/api/students/${student2Id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedBus: bus2Id, assignedRoute: routeId });

    s1Socket.disconnect();
  });
});

describe('Feature 3 & 4: Student Driver Details & Temporary Driver Replacement', () => {
  const todayIST = toIstDateString();
  let morningRepId;

  it('returns authorized regular driver details without confidential fields and blocks unrelated bus queries', async () => {
    const res = await request(baseUrl)
      .get('/api/students/driver-details')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(res.status).toBe(200);
    expect(res.body.driverDetails.name).toBe('Murugan');
    expect(res.body.driverDetails.phone).toBe('+91 9842700001');
    expect(res.body.driverDetails.busNumber).toBe('KEC-01');
    expect(res.body.driverDetails.assignmentStatus).toBe('Regular');
    expect(res.body.driverDetails.licenseNumber).toBeUndefined();
    expect(res.body.driverDetails.passwordHash).toBeUndefined();

    const forbidden = await request(baseUrl)
      .get(`/api/students/driver-details?busId=${bus2Id}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(forbidden.status).toBe(403);
  });

  it('assigns morning-only replacement, prevents conflicts, enforces trip control, supports mid-trip handover & separate GPS sessions, and restores regular driver', async () => {
    // Assign Driver B for morning shift today
    const repRes = await request(baseUrl)
      .post('/api/replacements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        busId: bus1Id,
        routeId,
        replacementDriverId: driverBId,
        startDate: todayIST,
        endDate: todayIST,
        shift: 'morning',
        reason: 'Medical leave',
        reasonNotes: 'Private medical detail',
      });
    expect(repRes.status).toBe(201);
    expect(repRes.body.replacement.status).toBe('Active');
    morningRepId = repRes.body.replacement._id;

    // Student notification created without private reason
    const stuNotifs = await Notification.find({ user: student1Id }).sort({ createdAt: -1 });
    expect(stuNotifs[0].message).toContain('KEC-01');
    expect(stuNotifs[0].message).toContain('Mr. Kumar');
    expect(stuNotifs[0].message).not.toContain('Medical leave');
    expect(stuNotifs[0].message).not.toContain('Private medical detail');

    // Overlapping bus/shift replacement blocked
    const dupBus = await request(baseUrl)
      .post('/api/replacements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        busId: bus1Id,
        replacementDriverId: driverCId,
        startDate: todayIST,
        endDate: todayIST,
        shift: 'full_day',
        reason: 'Emergency',
      });
    expect(dupBus.status).toBe(409);

    // Same replacement driver overlapping another bus blocked
    const dupDrv = await request(baseUrl)
      .post('/api/replacements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        busId: bus2Id,
        replacementDriverId: driverBId,
        startDate: todayIST,
        endDate: todayIST,
        shift: 'morning',
        reason: 'Driver leave',
      });
    expect(dupDrv.status).toBe(409);

    // Effective driver for morning is Driver B (Temporary); evening remains Driver A (Regular)
    const effMorning = await request(baseUrl)
      .get(`/api/replacements/effective/${bus1Id}?shift=morning`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(effMorning.body.effective.driver.name).toBe('Mr. Kumar');
    expect(effMorning.body.effective.assignmentStatus).toBe('Temporary');

    const effEvening = await request(baseUrl)
      .get(`/api/replacements/effective/${bus1Id}?shift=evening`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(effEvening.body.effective.driver.name).toBe('Murugan');
    expect(effEvening.body.effective.assignmentStatus).toBe('Regular');

    // Regular Driver A blocked from starting replaced morning trip
    const blockedStart = await request(baseUrl)
      .post('/api/trips/start')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ shift: 'morning' });
    expect(blockedStart.status).toBe(403);

    // Replacement Driver B starts morning trip and sends GPS fix
    const repStart = await request(baseUrl)
      .post('/api/trips/start')
      .set('Authorization', `Bearer ${driverBToken}`)
      .send({ shift: 'morning', busId: bus1Id });
    expect(repStart.status).toBe(201);
    const repTripId = repStart.body.trip._id;

    // Student sees replacement driver while morning trip is active
    const stuDriver = await request(baseUrl)
      .get('/api/students/driver-details')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(stuDriver.body.driverDetails.name).toBe('Mr. Kumar');
    expect(stuDriver.body.driverDetails.assignmentStatus).toBe('Temporary');

    // Driver B sends GPS
    const gpsB = await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverBToken}`)
      .send({
        tripId: repTripId,
        busId: bus1Id,
        latitude: 11.4547,
        longitude: 77.4422,
        speed: 35,
      });
    expect(gpsB.status).toBe(201);

    // Regular Driver A blocked from sending GPS on replaced trip
    const blockedGpsA = await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({
        tripId: repTripId,
        busId: bus1Id,
        latitude: 11.45,
        longitude: 77.44,
      });
    expect(blockedGpsA.status).toBe(403);

    // Authorized mid-trip handover from Driver B to Driver C
    const handoverRes = await request(baseUrl)
      .post(`/api/trips/${repTripId}/handover`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newDriverId: driverCId, reason: 'Emergency mid-route handover' });
    expect(handoverRes.status).toBe(200);
    expect(handoverRes.body.trip.driver.name).toBe('Senthil');

    // Driver C sends GPS fix -> separate GpsSession created, Driver B session preserved as Stopped
    const gpsC = await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverCToken}`)
      .send({
        tripId: repTripId,
        busId: bus1Id,
        latitude: 11.35,
        longitude: 77.52,
        speed: 40,
      });
    expect(gpsC.status).toBe(201);

    const tripSessions = await GpsSession.find({ trip: repTripId }).sort({ gpsOnAt: 1 });
    expect(tripSessions.length).toBe(2);
    expect(tripSessions[0].driverName).toBe('Mr. Kumar');
    expect(tripSessions[0].isClosed).toBe(true);
    expect(tripSessions[0].closedReason).toBe('handover');
    expect(tripSessions[1].driverName).toBe('Senthil');
    expect(tripSessions[1].isClosed).toBe(false);

    // End trip
    const endTrip = await request(baseUrl)
      .post(`/api/trips/${repTripId}/end`)
      .set('Authorization', `Bearer ${driverCToken}`);
    expect(endTrip.status).toBe(200);

    // Cancel morning replacement -> Driver A restored for morning too
    const cancelRes = await request(baseUrl)
      .patch(`/api/replacements/${morningRepId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.replacement.status).toBe('Cancelled');

    // Expired replacement automatically transitions to Completed
    await DriverReplacement.create({
      busId: bus1Id,
      routeId,
      originalDriverId: driverAId,
      replacementDriverId: driverBId,
      startDate: '2020-01-01',
      endDate: '2020-01-02',
      shift: 'full_day',
      reason: 'Other',
      status: 'Active',
      assignedBy: (await User.findOne({ role: 'admin' }))._id,
    });
    const effAfterExpiry = await request(baseUrl)
      .get(`/api/replacements/effective/${bus1Id}?shift=morning`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(effAfterExpiry.body.effective.driver.name).toBe('Murugan');
    expect(effAfterExpiry.body.effective.assignmentStatus).toBe('Regular');
  });
});

describe('Feature 6: Recent Bus Activity & GPS Session Lifecycle', () => {
  it('follows the IST GPS timing acceptance scenario, prevents duplicate rows, handles stale offline sweep + Socket.IO push, and keeps audit logs separate', async () => {
    // Clear previous GPS sessions for clean scenario verification
    await GpsSession.deleteMany({});

    // Starting a trip alone must NOT create a GPS session
    const tripStart = await request(baseUrl)
      .post('/api/trips/start')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ shift: 'morning' });
    expect(tripStart.status).toBe(201);
    const tripId = tripStart.body.trip._id;

    let activity = await request(baseUrl)
      .get('/api/admin/bus-activity')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(activity.status).toBe(200);
    expect(activity.body.sessions.length).toBe(0);

    // Connect admin Socket.IO client
    const adminSocket = ioClient(baseUrl, {
      auth: { token: adminToken },
      transports: ['websocket'],
    });
    await new Promise((resolve, reject) => {
      adminSocket.on('connect', resolve);
      adminSocket.on('connect_error', reject);
    });

    const receivedEvents = [];
    adminSocket.on('bus:activity', (row) => receivedEvents.push(row));

    // Concurrent first GPS fixes -> only ONE session created
    const [fix1, fix2] = await Promise.all([
      request(baseUrl)
        .post('/api/tracking/gps')
        .set('Authorization', `Bearer ${driverAToken}`)
        .send({ tripId, busId: bus1Id, latitude: 11.4547, longitude: 77.4422, speed: 30 }),
      request(baseUrl)
        .post('/api/tracking/gps')
        .set('Authorization', `Bearer ${driverAToken}`)
        .send({ tripId, busId: bus1Id, latitude: 11.4548, longitude: 77.4423, speed: 31 }),
    ]);
    expect(fix1.status).toBe(201);
    expect(fix2.status).toBe(201);

    activity = await request(baseUrl)
      .get('/api/admin/bus-activity')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(activity.body.sessions.length).toBe(1);
    expect(activity.body.sessions[0].status).toBe('Running');
    expect(activity.body.sessions[0].gpsOffTime).toBe('—');
    expect(activity.body.sessions[0].gpsOnTime).toMatch(/(AM|PM)$/);

    // Simulate stale GPS -> sweep marks Offline and emits Socket.IO event
    await GpsSession.updateOne(
      { trip: tripId, isClosed: false },
      { $set: { lastUpdateAt: new Date(Date.now() - env.gpsStaleThresholdMs - 10000) } }
    );
    const offlineEventPromise = new Promise((resolve) => {
      const handler = (row) => {
        if (row.status === 'Offline') {
          adminSocket.off('bus:activity', handler);
          resolve(row);
        }
      };
      adminSocket.on('bus:activity', handler);
    });
    const swept = await sweepStaleGpsSessions((row) => {
      getIo()?.to('role:admin').emit('bus:activity', row);
    });
    expect(swept.length).toBe(1);
    const offlineEvent = await offlineEventPromise;
    expect(offlineEvent.status).toBe('Offline');
    expect(offlineEvent.gpsOffTime).toBe('—');

    // Valid fix resumes same row to Running
    const resumeFix = await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ tripId, busId: bus1Id, latitude: 11.41, longitude: 77.5, speed: 34 });
    expect(resumeFix.status).toBe(201);

    activity = await request(baseUrl)
      .get('/api/admin/bus-activity')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(activity.body.sessions.length).toBe(1);
    expect(activity.body.sessions[0].status).toBe('Running');

    // Explicit Stop GPS Sharing -> records gpsOffAt
    const stopRes = await request(baseUrl)
      .post('/api/tracking/gps/stop')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ tripId, busId: bus1Id });
    expect(stopRes.status).toBe(200);
    expect(stopRes.body.session.status).toBe('Stopped');
    const recordedOffAt = stopRes.body.session.gpsOffAt;
    expect(recordedOffAt).toBeTruthy();

    // Ending trip later does NOT overwrite recorded gpsOffAt
    await new Promise((r) => setTimeout(r, 30));
    const endRes = await request(baseUrl)
      .post(`/api/trips/${tripId}/end`)
      .set('Authorization', `Bearer ${driverAToken}`);
    expect(endRes.status).toBe(200);

    activity = await request(baseUrl)
      .get('/api/admin/bus-activity')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(activity.body.sessions.length).toBe(1);
    expect(activity.body.sessions[0].gpsOffAt).toBe(recordedOffAt);

    // Evening shift trip ends without manual stop -> trip end closes session automatically
    const eveStart = await request(baseUrl)
      .post('/api/trips/start')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ shift: 'evening' });
    expect(eveStart.status).toBe(201);
    const eveTripId = eveStart.body.trip._id;

    await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ tripId: eveTripId, busId: bus1Id, latitude: 11.2742, longitude: 77.607, speed: 28 });

    await request(baseUrl)
      .post(`/api/trips/${eveTripId}/end`)
      .set('Authorization', `Bearer ${driverAToken}`);

    activity = await request(baseUrl)
      .get('/api/admin/bus-activity')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(activity.body.sessions.length).toBe(2);
    expect(activity.body.sessions[0].shift).toBe('evening');
    expect(activity.body.sessions[0].status).toBe('Stopped');
    expect(activity.body.sessions[1].shift).toBe('morning');

    // AuditLogs remain stored and excluded from bus-activity
    const auditCount = await AuditLog.countDocuments({ action: 'USER_LOGIN' });
    expect(auditCount).toBeGreaterThan(0);
    expect(
      activity.body.sessions.every((s) => ['Running', 'Stopped', 'Offline'].includes(s.status))
    ).toBe(true);

    adminSocket.disconnect();
  });
});

describe('Feature 2: Safe Driver Deletion in Admin Dashboard', () => {
  it('blocks non-admin deletion, blocks deletion during active trip, then safely deletes driver, revokes sessions, preserves history, and shows unavailable to students', async () => {
    // Student cannot delete driver
    const forbidden = await request(baseUrl)
      .delete(`/api/drivers/${driverAId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(forbidden.status).toBe(403);

    // Start active trip as Driver A -> deletion blocked (409)
    const activeStart = await request(baseUrl)
      .post('/api/trips/start')
      .set('Authorization', `Bearer ${driverAToken}`)
      .send({ shift: 'morning' });
    expect(activeStart.status).toBe(201);
    const activeTripId = activeStart.body.trip._id;

    const blockedDelete = await request(baseUrl)
      .delete(`/api/drivers/${driverAId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedDelete.status).toBe(409);

    // End trip first
    await request(baseUrl)
      .post(`/api/trips/${activeTripId}/end`)
      .set('Authorization', `Bearer ${driverAToken}`);

    // Now delete Driver A
    const delRes = await request(baseUrl)
      .delete(`/api/drivers/${driverAId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    // Removed from active driver list
    const listRes = await request(baseUrl)
      .get('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.body.drivers.some((d) => d._id === driverAId)).toBe(false);

    // Previous JWT immediately revoked
    const meAfterDel = await request(baseUrl)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${driverAToken}`);
    expect(meAfterDel.status).toBe(401);

    // Login blocked
    const loginAfterDel = await request(baseUrl)
      .post('/api/auth/login/driver')
      .send({ identifier: 'KEC-DRV-A1', password: 'Driver@123' });
    expect(loginAfterDel.status).toBe(403);

    // Bus marked as requiring driver assignment
    const busRes = await request(baseUrl)
      .get(`/api/buses/${bus1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(busRes.body.bus.assignedDriver).toBeNull();
    expect(busRes.body.bus.requiresDriverAssignment).toBe(true);

    // Student sees null driverDetails ("Driver details are currently unavailable.")
    const stuDrv = await request(baseUrl)
      .get('/api/students/driver-details')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(stuDrv.body.driverDetails).toBeNull();

    // Historical trips & audit log preserved
    const preservedTrips = await Trip.countDocuments({ driver: driverAId });
    expect(preservedTrips).toBeGreaterThan(0);
    const deleteAudit = await AuditLog.findOne({ action: 'DRIVER_DELETED', entityId: driverAId });
    expect(deleteAudit).toBeTruthy();

    // Cannot recreate/restore deleted driver
    const restoreAttempt = await request(baseUrl)
      .post('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Murugan',
        email: 'murugan.drv@kongu.edu',
        driverId: 'KEC-DRV-A1',
        phone: '9842700001',
        licenseNumber: 'TN33DRV0001',
        password: 'Driver@123',
      });
    expect(restoreAttempt.status).toBe(409);
  });
});

describe('Feature 5: Forgot Password — Email Reset Token (Stubbed SMTP Transport)', () => {
  it('sends reset email for student, driver, and admin without exposing token in API, enforces expiry/reuse/superseded tokens, revokes sessions, and handles failed delivery', async () => {
    const rolesToTest = [
      { role: 'student', email: 'arjun.f1@kongu.edu', loginPath: '/api/auth/login/student', identifier: '22CSR001' },
      { role: 'driver', email: 'kumar.drv@kongu.edu', loginPath: '/api/auth/login/driver', identifier: 'KEC-DRV-B2' },
      { role: 'admin', email: 'admin.feat@kongu.edu', loginPath: '/api/auth/login/admin', identifier: 'admin.feat@kongu.edu' },
    ];

    for (const entry of rolesToTest) {
      sentEmails.length = 0;

      // Request 1
      const req1 = await request(baseUrl)
        .post('/api/auth/forgot-password')
        .send({ email: entry.email });
      expect(req1.status).toBe(200);
      expect(req1.body.devResetToken).toBeUndefined();
      expect(req1.body.message).toBe(
        'If an account exists with this email address, password reset instructions will be sent to your registered email.'
      );
      expect(sentEmails.length).toBe(1);
      expect(verifyCount).toBeGreaterThan(0);
      expect(sentEmails[0].subject).toBe('KEC CampusBus – Password Reset Request');
      expect(sentEmails[0].text).toContain('Kongu Engineering College');
      expect(sentEmails[0].text).toContain('Transport Management System');
      expect(sentEmails[0].html).toContain('Reset My Password');
      expect(sentEmails[0].html).toContain('#FFDF00');

      const token1Match = sentEmails[0].text.match(/token is:\n\n([a-f0-9]+)\n/i);
      expect(token1Match).toBeTruthy();
      const firstToken = token1Match[1];

      // Stored in MongoDB only as hash
      const dbUser = await User.findOne({ email: entry.email }).select('+resetTokenHash');
      expect(dbUser.resetTokenHash).toBeTruthy();
      expect(dbUser.resetTokenHash).not.toBe(firstToken);

      // Request 2 supersedes Request 1
      const req2 = await request(baseUrl)
        .post('/api/auth/forgot-password')
        .send({ email: entry.email });
      expect(req2.status).toBe(200);
      expect(sentEmails.length).toBe(2);
      const token2Match = sentEmails[1].text.match(/token is:\n\n([a-f0-9]+)\n/i);
      const secondToken = token2Match[1];
      expect(sentEmails[1].text).toContain(
        `${env.frontendUrl.replace(/\/$/, '')}/forgot-password?token=${encodeURIComponent(secondToken)}`
      );

      // Superseded token rejected
      const useOld = await request(baseUrl)
        .post('/api/auth/reset-password')
        .send({ token: firstToken, newPassword: 'NewPass@999' });
      expect(useOld.status).toBe(400);

      // Capture existing session token before reset
      const priorToken =
        entry.role === 'student'
          ? student1Token
          : entry.role === 'driver'
            ? driverBToken
            : adminToken;

      // Reset with latest token
      const resetOk = await request(baseUrl)
        .post('/api/auth/reset-password')
        .send({ token: secondToken, newPassword: 'NewPass@999' });
      expect(resetOk.status).toBe(200);
      expect(resetOk.body.role).toBe(entry.role);
      expect(resetOk.body.message).toBe(
        'Password reset successfully. Please login with your new password.'
      );

      // Old password no longer works
      const oldPwdPayload =
        entry.role === 'admin'
          ? { email: entry.identifier, password: 'AdminFeat@123' }
          : {
              identifier: entry.identifier,
              password: entry.role === 'student' ? 'Password@123' : 'Driver@123',
            };
      const oldPwdLogin = await request(baseUrl).post(entry.loginPath).send(oldPwdPayload);
      expect(oldPwdLogin.status).toBe(401);

      // Reuse rejected
      const reuseRes = await request(baseUrl)
        .post('/api/auth/reset-password')
        .send({ token: secondToken, newPassword: 'NewPass@888' });
      expect(reuseRes.status).toBe(400);

      // Previous session revoked
      const oldSessionCheck = await request(baseUrl)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${priorToken}`);
      expect(oldSessionCheck.status).toBe(401);

      // Login with new password succeeds
      const loginPayload =
        entry.role === 'admin'
          ? { email: entry.identifier, password: 'NewPass@999' }
          : { identifier: entry.identifier, password: 'NewPass@999' };
      const newLogin = await request(baseUrl).post(entry.loginPath).send(loginPayload);
      expect(newLogin.status).toBe(200);
      expect(newLogin.body.token).toBeTruthy();
    }

    // Expired token rejected
    await request(baseUrl)
      .post('/api/auth/forgot-password')
      .send({ email: 'arjun.f1@kongu.edu' });
    const latestMail = sentEmails[sentEmails.length - 1];
    const expToken = latestMail.text.match(/token is:\n\n([a-f0-9]+)\n/i)[1];
    await User.updateOne(
      { email: 'arjun.f1@kongu.edu' },
      { $set: { resetTokenExpiresAt: new Date(Date.now() - 60000) } }
    );
    const expiredRes = await request(baseUrl)
      .post('/api/auth/reset-password')
      .send({ token: expToken, newPassword: 'ExpiredTest@123' });
    expect(expiredRes.status).toBe(400);

    // Unknown email returns generic 200 without sending email
    const beforeCount = sentEmails.length;
    const unknownRes = await request(baseUrl)
      .post('/api/auth/forgot-password')
      .send({ email: 'nonexistent.user@kongu.edu' });
    expect(unknownRes.status).toBe(200);
    expect(sentEmails.length).toBe(beforeCount);

    // Delivery failure returns 503 and clears unused resetTokenHash
    shouldFailEmail = true;
    const failRes = await request(baseUrl)
      .post('/api/auth/forgot-password')
      .send({ email: 'arjun.f1@kongu.edu' });
    expect(failRes.status).toBe(503);
    const afterFailUser = await User.findOne({ email: 'arjun.f1@kongu.edu' }).select(
      '+resetTokenHash'
    );
    expect(afterFailUser.resetTokenHash).toBeUndefined();
    shouldFailEmail = false;
  });
});

describe('Remember Password, Persistent HttpOnly Cookie & Explicit Logout Revocation', () => {
  it('handles rememberMe=false (no persistent cookie), rememberMe=true (HttpOnly cookie + CSRF guard), clear-session, and full server-side revocation on logout', async () => {
    // Case 1: rememberMe = false -> clears cookie and does not set persistent kec_session
    const tempLogin = await request(baseUrl)
      .post('/api/auth/login/student')
      .send({ identifier: '22CSR001', password: 'NewPass@999', rememberMe: false });
    expect(tempLogin.status).toBe(200);
    const tempCookies = tempLogin.headers['set-cookie'] || [];
    expect(tempCookies.some((c) => c.startsWith('kec_session=kec') && c.includes('Max-Age'))).toBe(false);

    // Explicit logout revokes temporary token immediately
    const tempLogout = await request(baseUrl)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${tempLogin.body.token}`);
    expect(tempLogout.status).toBe(200);

    const afterTempLogout = await request(baseUrl)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tempLogin.body.token}`);
    expect(afterTempLogout.status).toBe(401);

    // Case 2: rememberMe = true -> sets HttpOnly SameSite=Lax persistent cookie
    const persistLogin = await request(baseUrl)
      .post('/api/auth/login/student')
      .send({ identifier: '22CSR001', password: 'NewPass@999', rememberMe: true });
    expect(persistLogin.status).toBe(200);
    const setCookies = persistLogin.headers['set-cookie'] || [];
    const sessionCookie = setCookies.find((c) => c.startsWith('kec_session='));
    expect(sessionCookie).toBeTruthy();
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Lax');

    const cookiePair = sessionCookie.split(';')[0];

    // Cookie-only /me succeeds
    const cookieMe = await request(baseUrl)
      .get('/api/auth/me')
      .set('Cookie', [cookiePair]);
    expect(cookieMe.status).toBe(200);
    expect(cookieMe.body.user.rollNumber).toBe('22CSR001');

    // Cross-origin cookie state-changing request blocked (CSRF protection)
    const csrfBlocked = await request(baseUrl)
      .post('/api/auth/logout')
      .set('Cookie', [cookiePair])
      .set('Origin', 'https://evil.example.com');
    expect(csrfBlocked.status).toBe(403);

    // Explicit logout revokes tokenVersion and clears cookie
    const persistLogout = await request(baseUrl)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${persistLogin.body.token}`)
      .set('Cookie', [cookiePair]);
    expect(persistLogout.status).toBe(200);

    const afterLogoutCookie = await request(baseUrl)
      .get('/api/auth/me')
      .set('Cookie', [cookiePair]);
    expect(afterLogoutCookie.status).toBe(401);

    const afterLogoutBearer = await request(baseUrl)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${persistLogin.body.token}`);
    expect(afterLogoutBearer.status).toBe(401);

    // Case 3: Forget saved login (/api/auth/clear-session) revokes & clears cookie
    const loginAgain = await request(baseUrl)
      .post('/api/auth/login/student')
      .send({ identifier: '22CSR001', password: 'NewPass@999', rememberMe: true });
    const cookieAgain = (loginAgain.headers['set-cookie'] || [])
      .find((c) => c.startsWith('kec_session='))
      .split(';')[0];

    const clearRes = await request(baseUrl)
      .post('/api/auth/clear-session')
      .set('Cookie', [cookieAgain]);
    expect(clearRes.status).toBe(200);

    const afterClear = await request(baseUrl)
      .get('/api/auth/me')
      .set('Cookie', [cookieAgain]);
    expect(afterClear.status).toBe(401);
  });
});
