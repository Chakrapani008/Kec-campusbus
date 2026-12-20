import http from 'http';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { io as ioClient } from 'socket.io-client';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import app from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { initSocketServer } from '../sockets/socketHandler.js';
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

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/kec_campusbus_test';

let server;
let baseUrl;
let adminToken;
let driverToken;
let studentToken;
let createdRouteId;
let createdBusId;
let createdDriverId;
let createdStudentId;
let activeTripId;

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
  ]);

  const adminHash = await bcrypt.hash('AdminTest@123', 10);
  await User.create({
    name: 'Test Admin',
    email: 'admin.test@kongu.edu',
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
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
});

describe('KEC CampusBus End-to-End API & Real-Time GPS Tests', () => {
  it('logs in admin and blocks student from admin endpoints', async () => {
    const res = await request(baseUrl)
      .post('/api/auth/login/admin')
      .send({ email: 'admin.test@kongu.edu', password: 'AdminTest@123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('admin');
    adminToken = res.body.token;
  });

  it('registers a student as pending, blocks login until admin approves', async () => {
    const reg = await request(baseUrl).post('/api/auth/register/student').send({
      name: 'Kavya S',
      rollNumber: '22CSR099',
      department: 'CSE',
      year: 3,
      email: 'kavya.22csr099@kongu.edu',
      password: 'Password@123',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.user.approvalStatus).toBe('pending');
    createdStudentId = reg.body.user._id;

    const blockedLogin = await request(baseUrl).post('/api/auth/login/student').send({
      identifier: '22CSR099',
      password: 'Password@123',
    });
    expect(blockedLogin.status).toBe(403);

    const approve = await request(baseUrl)
      .patch(`/api/students/${createdStudentId}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'approved' });
    expect(approve.status).toBe(200);

    const login = await request(baseUrl).post('/api/auth/login/student').send({
      identifier: '22CSR099',
      password: 'Password@123',
    });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
    studentToken = login.body.token;

    // Role restriction check
    const forbidden = await request(baseUrl)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('creates route, driver, bus, schedule and assigns student', async () => {
    const routeRes = await request(baseUrl)
      .post('/api/routes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        routeCode: 'KEC-T01',
        routeName: 'Perundurai to KEC',
        origin: 'Perundurai',
        distanceKm: 7,
        estimatedDurationMin: 18,
        stops: [
          { name: 'Perundurai Bus Stand', order: 0, latitude: 11.2764, longitude: 77.5844, morningTime: '08:00 AM' },
          { name: 'KEC Main Gate', order: 1, latitude: 11.2742, longitude: 77.6070, morningTime: '08:18 AM' },
        ],
      });
    expect(routeRes.status).toBe(201);
    createdRouteId = routeRes.body.route._id;

    const driverRes = await request(baseUrl)
      .post('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Driver Test',
        email: 'driver.test@kongu.edu',
        driverId: 'KEC-DRV-99',
        phone: '9842709999',
        licenseNumber: 'TN33TEST9999',
        password: 'Driver@123',
      });
    expect(driverRes.status).toBe(201);
    createdDriverId = driverRes.body.driver._id;

    const busRes = await request(baseUrl)
      .post('/api/buses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        busNumber: 'KEC-T99',
        registrationNumber: 'TN 33 KEC 9999',
        capacity: 52,
        assignedDriver: createdDriverId,
        assignedRoute: createdRouteId,
      });
    expect(busRes.status).toBe(201);
    createdBusId = busRes.body.bus._id;

    const assignStudent = await request(baseUrl)
      .patch(`/api/students/${createdStudentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedBus: createdBusId, assignedRoute: createdRouteId });
    expect(assignStudent.status).toBe(200);

    const scheduleRes = await request(baseUrl)
      .post('/api/schedules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        route: createdRouteId,
        bus: createdBusId,
        driver: createdDriverId,
        shift: 'morning',
        departureTime: '08:00 AM',
        arrivalTime: '08:18 AM',
      });
    expect(scheduleRes.status).toBe(201);
  });

  it('starts trip as driver, streams real GPS via Socket.IO to student, calculates geofence & ETA, and ends trip', async () => {
    const driverLogin = await request(baseUrl).post('/api/auth/login/driver').send({
      identifier: 'KEC-DRV-99',
      password: 'Driver@123',
    });
    expect(driverLogin.status).toBe(200);
    driverToken = driverLogin.body.token;

    const startRes = await request(baseUrl)
      .post('/api/trips/start')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ shift: 'morning' });
    expect(startRes.status).toBe(201);
    activeTripId = startRes.body.trip._id;

    // Connect student socket
    const studentSocket = ioClient(baseUrl, {
      auth: { token: studentToken },
      transports: ['websocket'],
    });

    await new Promise((resolve, reject) => {
      studentSocket.on('connect', resolve);
      studentSocket.on('connect_error', reject);
    });

    const receivedLocationPromise = new Promise((resolve) => {
      studentSocket.on('bus:location', (payload) => resolve(payload));
    });

    // Driver sends GPS near first stop (geofence hit) with speed 32 km/h
    const gpsRes = await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        tripId: activeTripId,
        busId: createdBusId,
        latitude: 11.2764,
        longitude: 77.5844,
        accuracy: 10,
        speed: 32,
      });

    expect(gpsRes.status).toBe(201);
    expect(gpsRes.body.location.progress.geofenceMatchedStopIndex).toBe(0);
    expect(gpsRes.body.location.progress.nextStop.name).toBe('KEC Main Gate');
    expect(gpsRes.body.location.eta.etaMinutes).toBeGreaterThan(0);

    const socketEvent = await receivedLocationPromise;
    expect(socketEvent.busId).toBe(createdBusId);
    expect(socketEvent.latitude).toBe(11.2764);

    // Without speed -> ETA unavailable (no fake ETA)
    const gpsNoSpeed = await request(baseUrl)
      .post('/api/tracking/gps')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        tripId: activeTripId,
        busId: createdBusId,
        latitude: 11.2755,
        longitude: 77.5950,
        accuracy: 15,
        speed: null,
      });
    expect(gpsNoSpeed.status).toBe(201);
    expect(gpsNoSpeed.body.location.eta.etaLabel).toBe('ETA unavailable');

    studentSocket.disconnect();

    const endRes = await request(baseUrl)
      .post(`/api/trips/${activeTripId}/end`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(endRes.status).toBe(200);
    expect(endRes.body.trip.status).toBe('completed');
  });

  it('reports incident, resolves with student alert, and exports CSV reports', async () => {
    const incRes = await request(baseUrl)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        type: 'traffic_delay',
        title: 'Railway gate closed near Perundurai',
        description: 'Expecting 10 minute delay due to railway crossing.',
      });
    expect(incRes.status).toBe(201);

    const resolveRes = await request(baseUrl)
      .patch(`/api/incidents/${incRes.body.incident._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'resolved',
        adminNotes: 'Gate reopened; bus moving normally.',
        publishStudentAlert: true,
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.incident.status).toBe('resolved');

    const overviewRes = await request(baseUrl)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.overview.totalBuses).toBe(1);

    const csvRes = await request(baseUrl)
      .get('/api/admin/reports?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('KEC-T99');
  });

  it('submits late-bus attendance request as student and approves it in admin module', async () => {
    const createRes = await request(baseUrl)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        busId: createdBusId,
        attendanceDate: '2026-12-17',
        shift: 'morning',
        collegeCutoffTime: '08:30 AM',
        actualArrivalTime: '08:52 AM',
        delayMinutes: 22,
        reasonCategory: 'bus_late',
        description: 'Bus arrived after 08:30 AM due to railway gate closure.',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.request.status).toBe('pending');
    const reqId = createRes.body.request._id;

    const adminListRes = await request(baseUrl)
      .get('/api/attendance?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminListRes.status).toBe(200);
    expect(adminListRes.body.requests.length).toBe(1);

    const reviewRes = await request(baseUrl)
      .patch(`/api/attendance/${reqId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'approved',
        adminRemarks: 'Verified delay on Perundurai route; attendance excused.',
      });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.request.status).toBe('approved');

    const studentListRes = await request(baseUrl)
      .get('/api/attendance')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentListRes.status).toBe(200);
    expect(studentListRes.body.requests[0].status).toBe('approved');
  });
});
