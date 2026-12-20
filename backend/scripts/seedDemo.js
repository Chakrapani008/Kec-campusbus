import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { Schedule } from '../models/Schedule.js';
import { Trip } from '../models/Trip.js';
import { Announcement } from '../models/Announcement.js';
import { Notification } from '../models/Notification.js';

const DEMO_ROUTES = [
  {
    routeCode: 'KEC-R01',
    routeName: 'Gobichettipalayam to KEC (Demo)',
    origin: 'Gobichettipalayam',
    destination: 'Kongu Engineering College (KEC), Perundurai',
    distanceKm: 36,
    estimatedDurationMin: 55,
    isDemoData: true,
    stops: [
      { name: 'Gobichettipalayam Bus Stand', order: 0, latitude: 11.4547, longitude: 77.4422, morningTime: '07:20 AM', eveningTime: '05:45 PM' },
      { name: 'Kavindapadi', order: 1, latitude: 11.4258, longitude: 77.5476, morningTime: '07:38 AM', eveningTime: '05:25 PM' },
      { name: 'Chithode', order: 2, latitude: 11.3910, longitude: 77.6605, morningTime: '07:55 AM', eveningTime: '05:05 PM' },
      { name: 'Perundurai Bus Stand', order: 3, latitude: 11.2764, longitude: 77.5844, morningTime: '08:10 AM', eveningTime: '04:50 PM' },
      { name: 'Kongu Engineering College (KEC)', order: 4, latitude: 11.2742, longitude: 77.6070, morningTime: '08:20 AM', eveningTime: '04:40 PM' },
    ],
  },
  {
    routeCode: 'KEC-R02',
    routeName: 'Erode to KEC (Demo)',
    origin: 'Erode',
    destination: 'Kongu Engineering College (KEC), Perundurai',
    distanceKm: 19,
    estimatedDurationMin: 35,
    isDemoData: true,
    stops: [
      { name: 'Erode Central Bus Stand', order: 0, latitude: 11.3410, longitude: 77.7172, morningTime: '07:45 AM', eveningTime: '05:25 PM' },
      { name: 'Erode Collectorate', order: 1, latitude: 11.3315, longitude: 77.6945, morningTime: '07:53 AM', eveningTime: '05:15 PM' },
      { name: 'Thindal', order: 2, latitude: 11.3185, longitude: 77.6730, morningTime: '08:02 AM', eveningTime: '05:05 PM' },
      { name: 'Nasiyanur', order: 3, latitude: 11.2980, longitude: 77.6440, morningTime: '08:10 AM', eveningTime: '04:55 PM' },
      { name: 'Kongu Engineering College (KEC)', order: 4, latitude: 11.2742, longitude: 77.6070, morningTime: '08:20 AM', eveningTime: '04:40 PM' },
    ],
  },
  {
    routeCode: 'KEC-R03',
    routeName: 'Bhavani to KEC (Demo)',
    origin: 'Bhavani',
    destination: 'Kongu Engineering College (KEC), Perundurai',
    distanceKm: 28,
    estimatedDurationMin: 45,
    isDemoData: true,
    stops: [
      { name: 'Bhavani Bus Stand', order: 0, latitude: 11.4479, longitude: 77.6845, morningTime: '07:35 AM', eveningTime: '05:35 PM' },
      { name: 'Lakshmi Nagar', order: 1, latitude: 11.4180, longitude: 77.6750, morningTime: '07:45 AM', eveningTime: '05:22 PM' },
      { name: 'Chithode Four Roads', order: 2, latitude: 11.3910, longitude: 77.6605, morningTime: '07:55 AM', eveningTime: '05:10 PM' },
      { name: 'Nasiyanur Bypass', order: 3, latitude: 11.2980, longitude: 77.6440, morningTime: '08:10 AM', eveningTime: '04:55 PM' },
      { name: 'Kongu Engineering College (KEC)', order: 4, latitude: 11.2742, longitude: 77.6070, morningTime: '08:20 AM', eveningTime: '04:40 PM' },
    ],
  },
  {
    routeCode: 'KEC-R04',
    routeName: 'Tiruppur to KEC (Demo)',
    origin: 'Tiruppur',
    destination: 'Kongu Engineering College (KEC), Perundurai',
    distanceKm: 42,
    estimatedDurationMin: 60,
    isDemoData: true,
    stops: [
      { name: 'Tiruppur Old Bus Stand', order: 0, latitude: 11.1085, longitude: 77.3411, morningTime: '07:15 AM', eveningTime: '05:50 PM' },
      { name: 'Chengappalli NH544', order: 1, latitude: 11.2090, longitude: 77.4240, morningTime: '07:38 AM', eveningTime: '05:25 PM' },
      { name: 'Vijayamangalam Toll', order: 2, latitude: 11.2330, longitude: 77.4880, morningTime: '07:52 AM', eveningTime: '05:10 PM' },
      { name: 'Perundurai SIPCOT', order: 3, latitude: 11.2695, longitude: 77.5960, morningTime: '08:10 AM', eveningTime: '04:50 PM' },
      { name: 'Kongu Engineering College (KEC)', order: 4, latitude: 11.2742, longitude: 77.6070, morningTime: '08:20 AM', eveningTime: '04:40 PM' },
    ],
  },
  {
    routeCode: 'KEC-R05',
    routeName: 'Perundurai to KEC (Demo)',
    origin: 'Perundurai',
    destination: 'Kongu Engineering College (KEC), Perundurai',
    distanceKm: 7,
    estimatedDurationMin: 18,
    isDemoData: true,
    stops: [
      { name: 'Perundurai New Bus Stand', order: 0, latitude: 11.2764, longitude: 77.5844, morningTime: '08:02 AM', eveningTime: '05:00 PM' },
      { name: 'Perundurai Hospital Corner', order: 1, latitude: 11.2748, longitude: 77.5905, morningTime: '08:08 AM', eveningTime: '04:53 PM' },
      { name: 'SIPCOT Main Gate', order: 2, latitude: 11.2695, longitude: 77.5960, morningTime: '08:14 AM', eveningTime: '04:47 PM' },
      { name: 'Kongu Engineering College (KEC)', order: 3, latitude: 11.2742, longitude: 77.6070, morningTime: '08:20 AM', eveningTime: '04:40 PM' },
    ],
  },
];

async function seedDemo() {
  await connectDatabase();

  // 1. Ensure initial admin exists
  const adminHash = await bcrypt.hash(env.adminPassword, 10);
  const admin = await User.findOneAndUpdate(
    { email: env.adminEmail.toLowerCase() },
    {
      $setOnInsert: {
        name: env.adminName,
        email: env.adminEmail.toLowerCase(),
        passwordHash: adminHash,
        role: 'admin',
        approvalStatus: 'approved',
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Seed 5 KEC demo routes
  const routeDocs = [];
  for (const r of DEMO_ROUTES) {
    const doc = await Route.findOneAndUpdate(
      { routeCode: r.routeCode },
      { $set: r },
      { upsert: true, new: true }
    );
    routeDocs.push(doc);
  }

  // 3. Seed 5 demo drivers + 5 demo buses
  const driverPasswordHash = await bcrypt.hash('Driver@123', 10);
  const demoDriversData = [
    { name: 'Karthikeyan S', email: 'driver1@kongu.edu', driverId: 'KEC-DRV-01', phone: '9842701001', licenseNumber: 'TN3320180011221' },
    { name: 'Muruganandam P', email: 'driver2@kongu.edu', driverId: 'KEC-DRV-02', phone: '9842701002', licenseNumber: 'TN3320170033442' },
    { name: 'Senthil Kumar R', email: 'driver3@kongu.edu', driverId: 'KEC-DRV-03', phone: '9842701003', licenseNumber: 'TN3320190055663' },
    { name: 'Balasubramanian V', email: 'driver4@kongu.edu', driverId: 'KEC-DRV-04', phone: '9842701004', licenseNumber: 'TN3920160077884' },
    { name: 'Palanisamy M', email: 'driver5@kongu.edu', driverId: 'KEC-DRV-05', phone: '9842701005', licenseNumber: 'TN3320200099005' },
  ];

  const demoBusesData = [
    { busNumber: 'KEC-DEMO-01', registrationNumber: 'TN 33 KEC 1001', capacity: 54 },
    { busNumber: 'KEC-DEMO-02', registrationNumber: 'TN 33 KEC 1002', capacity: 54 },
    { busNumber: 'KEC-DEMO-03', registrationNumber: 'TN 33 KEC 1003', capacity: 52 },
    { busNumber: 'KEC-DEMO-04', registrationNumber: 'TN 33 KEC 1004', capacity: 54 },
    { busNumber: 'KEC-DEMO-05', registrationNumber: 'TN 33 KEC 1005', capacity: 48 },
  ];

  const busDocs = [];
  const driverDocs = [];

  for (let i = 0; i < 5; i += 1) {
    const route = routeDocs[i];
    const dData = demoDriversData[i];
    const bData = demoBusesData[i];

    const driver = await User.findOneAndUpdate(
      { email: dData.email },
      {
        $set: {
          name: dData.name,
          driverId: dData.driverId,
          phone: dData.phone,
          licenseNumber: dData.licenseNumber,
          role: 'driver',
          approvalStatus: 'approved',
          isActive: true,
          assignedRoute: route._id,
          isDemoData: true,
        },
        $setOnInsert: { passwordHash: driverPasswordHash },
      },
      { upsert: true, new: true }
    );

    const bus = await Bus.findOneAndUpdate(
      { busNumber: bData.busNumber },
      {
        $set: {
          registrationNumber: bData.registrationNumber,
          capacity: bData.capacity,
          assignedDriver: driver._id,
          assignedRoute: route._id,
          isActive: true,
          isDemoData: true,
          notes: 'Demonstration KEC bus — replace with official fleet data in Admin.',
        },
      },
      { upsert: true, new: true }
    );

    driver.assignedBus = bus._id;
    await driver.save();

    driverDocs.push(driver);
    busDocs.push(bus);

    // Seed morning & evening schedules
    const morningDep = route.stops[0]?.morningTime || '07:30 AM';
    const morningArr = route.stops[route.stops.length - 1]?.morningTime || '08:20 AM';
    const eveningDep = route.stops[route.stops.length - 1]?.eveningTime || '04:40 PM';
    const eveningArr = route.stops[0]?.eveningTime || '05:35 PM';

    await Schedule.findOneAndUpdate(
      { bus: bus._id, shift: 'morning' },
      {
        $set: {
          route: route._id,
          driver: driver._id,
          departureTime: morningDep,
          arrivalTime: morningArr,
          isActive: true,
          isDemoData: true,
        },
      },
      { upsert: true }
    );

    await Schedule.findOneAndUpdate(
      { bus: bus._id, shift: 'evening' },
      {
        $set: {
          route: route._id,
          driver: driver._id,
          departureTime: eveningDep,
          arrivalTime: eveningArr,
          isActive: true,
          isDemoData: true,
        },
      },
      { upsert: true }
    );
  }

  // 4. Seed demo approved student + pending student
  const studentPasswordHash = await bcrypt.hash('Student@123', 10);
  const demoStudent = await User.findOneAndUpdate(
    { email: 'arjun.22csr015@kongu.edu' },
    {
      $set: {
        name: 'Arjun Krishnan (Demo)',
        rollNumber: '22CSR015',
        department: 'Computer Science & Engineering',
        year: 3,
        role: 'student',
        approvalStatus: 'approved',
        isActive: true,
        assignedBus: busDocs[1]._id,
        assignedRoute: routeDocs[1]._id,
        isDemoData: true,
      },
      $setOnInsert: { passwordHash: studentPasswordHash },
    },
    { upsert: true, new: true }
  );

  await User.findOneAndUpdate(
    { email: 'priya.23itr042@kongu.edu' },
    {
      $set: {
        name: 'Priya Dharshini (Pending Demo)',
        rollNumber: '23ITR042',
        department: 'Information Technology',
        year: 2,
        role: 'student',
        approvalStatus: 'pending',
        isActive: true,
        isDemoData: true,
      },
      $setOnInsert: { passwordHash: studentPasswordHash },
    },
    { upsert: true }
  );

  // 5. Seed sample completed trip history
  const existingTrip = await Trip.findOne({ bus: busDocs[1]._id, status: 'completed' });
  if (!existingTrip) {
    await Trip.create({
      bus: busDocs[1]._id,
      route: routeDocs[1]._id,
      driver: driverDocs[1]._id,
      shift: 'morning',
      status: 'completed',
      tripCondition: 'on_time',
      startedAt: new Date(Date.now() - 4 * 3600 * 1000),
      endedAt: new Date(Date.now() - 3.3 * 3600 * 1000),
      currentStopIndex: 4,
      completedStopIndices: [0, 1, 2, 3, 4],
      isSimulated: true,
    });
  }

  // 6. Seed demonstration announcements
  const annCount = await Announcement.countDocuments({ isDemoData: true });
  if (annCount === 0) {
    const ann1 = await Announcement.create({
      title: 'Demonstration Data Notice — KEC CampusBus',
      message:
        'Sample routes (Gobichettipalayam, Erode, Bhavani, Tiruppur, Perundurai) and timings are demonstration records. Administrators can update them with official KEC transport schedules.',
      category: 'general',
      targetRoute: null,
      targetRoles: ['student', 'driver', 'admin'],
      isPublished: true,
      createdBy: admin._id,
      isDemoData: true,
    });
    const ann2 = await Announcement.create({
      title: 'Erode Route Morning Boarding Reminder (Demo)',
      message:
        'Students boarding at Erode Central Bus Stand and Thindal are requested to arrive 5 minutes prior to departure.',
      category: 'schedule_change',
      targetRoute: routeDocs[1]._id,
      targetRoles: ['student', 'driver'],
      isPublished: true,
      createdBy: admin._id,
      isDemoData: true,
    });

    await Notification.create([
      {
        user: demoStudent._id,
        announcement: ann1._id,
        title: ann1.title,
        message: ann1.message,
        category: ann1.category,
      },
      {
        user: demoStudent._id,
        announcement: ann2._id,
        title: ann2.title,
        message: ann2.message,
        category: ann2.category,
      },
    ]);
  }

  console.log('[SeedDemo] KEC CampusBus demonstration data seeded successfully.');
  console.log('  Demo Admin   : admin@kongu.edu / KecAdmin@2026');
  console.log('  Demo Student : arjun.22csr015@kongu.edu (or 22CSR015) / Student@123');
  console.log('  Demo Driver  : driver2@kongu.edu (or KEC-DRV-02) / Driver@123');

  await disconnectDatabase();
}

seedDemo().catch(async (err) => {
  console.error('[SeedDemo Error]', err);
  await disconnectDatabase();
  process.exit(1);
});
