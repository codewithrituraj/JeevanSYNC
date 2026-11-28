import bcrypt from 'bcryptjs';
import prisma from '../src/config/prisma.js';
import {
  DEMO_HOSPITALS,
  DEMO_DOCTORS,
  DEMO_BEDS,
  BLOOD_GROUP_KEYS,
  DEMO_BLOOD_BY_HOSPITAL,
  DEMO_LAB_TESTS,
  DEMO_INSURERS,
  DEMO_INSURANCE_LINKS,
} from './seed-data.js';

const ALL_HALF_HOUR_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
];

const minsAgoDate = (mins) => new Date(Date.now() - mins * 60 * 1000);

const buildDeterministicSchedule = (docIndex, rating) => {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const weeklySchedule = {};
  const slotsByDate = {};
  const slotCount = 6 + (docIndex % 5); // 6 to 10 slots per day

  for (let offset = 0; offset < 7; offset++) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const dateKey = d.toISOString().split('T')[0];
    const dayName = days[d.getDay()];

    const daySlots = [];
    for (let i = 0; i < slotCount; i++) {
      const slot = ALL_HALF_HOUR_SLOTS[(i + docIndex) % ALL_HALF_HOUR_SLOTS.length];
      daySlots.push(slot);
    }
    daySlots.sort();
    weeklySchedule[dayName] = daySlots;

    // Deterministically mark ~25% of slots as booked
    slotsByDate[dateKey] = daySlots.map((time, idx) => ({
      time,
      booked: (idx + offset + docIndex) % 4 === 0,
    }));
  }

  // Find earliest open slot across next 7 days
  let nextAvailableSlot = null;
  for (const [dateKey, list] of Object.entries(slotsByDate)) {
    const open = list.find((s) => !s.booked);
    if (open) {
      nextAvailableSlot = `${dateKey} ${open.time}`;
      break;
    }
  }

  return {
    ...weeklySchedule,
    rating,
    slotsByDate,
    nextAvailableSlot,
  };
};

async function resetDemoRows() {
  console.log('🧹 Resetting demo-prefixed rows only...');
  await prisma.hospitalInsurance.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.insuranceProvider.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.diagnosticTest.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.bloodInventory.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.bedAvailability.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.doctor.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.user.deleteMany({ where: { id: { startsWith: 'demo-' } } });
  await prisma.hospital.deleteMany({ where: { id: { startsWith: 'demo-' } } });
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    console.error('❌ Refusing to run demo seed in production without ALLOW_DEMO_SEED=true.');
    process.exit(1);
  }

  if (process.argv.includes('--reset')) {
    await resetDemoRows();
  }

  console.log('🌱 Seeding JeevanSYNC Demo Data (idempotent)...');
  const passwordHash = await bcrypt.hash('Demo@1234', 10);

  // 1. Hospitals (6)
  for (const h of DEMO_HOSPITALS) {
    await prisma.hospital.upsert({
      where: { id: h.id },
      update: {
        name: h.name,
        address: h.address,
        city: h.city,
        state: h.state,
        pincode: h.pincode,
        latitude: h.latitude,
        longitude: h.longitude,
        contactPhone: h.contactPhone,
        emergencyContact: h.emergencyContact,
        isVerified: true,
      },
      create: {
        id: h.id,
        name: h.name,
        address: h.address,
        city: h.city,
        state: h.state,
        pincode: h.pincode,
        latitude: h.latitude,
        longitude: h.longitude,
        contactPhone: h.contactPhone,
        emergencyContact: h.emergencyContact,
        isVerified: true,
      },
    });
  }

  // 2. Doctors (14) — link existing Dr. Ananya Sen user if present
  for (let i = 0; i < DEMO_DOCTORS.length; i++) {
    const doc = DEMO_DOCTORS[i];
    const scheduleJson = buildDeterministicSchedule(i, doc.rating);

    let userRecord = await prisma.user.findFirst({
      where: {
        OR: [
          { id: `demo-user-${doc.id}` },
          { name: doc.name, role: 'DOCTOR' },
        ],
      },
    });

    if (!userRecord) {
      userRecord = await prisma.user.upsert({
        where: { phone: doc.phone },
        update: { name: doc.name, hospitalId: doc.hospitalId, role: 'DOCTOR' },
        create: {
          id: `demo-user-${doc.id}`,
          name: doc.name,
          phone: doc.phone,
          email: doc.email,
          passwordHash,
          role: 'DOCTOR',
          hospitalId: doc.hospitalId,
        },
      });
    }

    await prisma.doctor.upsert({
      where: { userId: userRecord.id },
      update: {
        hospitalId: doc.hospitalId,
        specialty: doc.specialty,
        qualification: doc.qualification,
        experienceYears: doc.experienceYears,
        consultationFee: doc.consultationFee,
        scheduleJson,
        isActive: true,
      },
      create: {
        id: doc.id,
        userId: userRecord.id,
        hospitalId: doc.hospitalId,
        specialty: doc.specialty,
        qualification: doc.qualification,
        experienceYears: doc.experienceYears,
        consultationFee: doc.consultationFee,
        scheduleJson,
        isActive: true,
      },
    });
  }

  // 3. Beds (36)
  for (let i = 0; i < DEMO_BEDS.length; i++) {
    const b = DEMO_BEDS[i];
    const updatedAt = minsAgoDate(1 + (i % 28));
    await prisma.bedAvailability.upsert({
      where: {
        hospitalId_wardType: {
          hospitalId: b.hospitalId,
          wardType: b.wardType,
        },
      },
      update: {
        totalBeds: b.totalBeds,
        occupiedBeds: b.occupiedBeds,
        updatedAt,
      },
      create: {
        id: `demo-bed-${b.hospitalId}-${b.wardType}`,
        hospitalId: b.hospitalId,
        wardType: b.wardType,
        totalBeds: b.totalBeds,
        occupiedBeds: b.occupiedBeds,
        updatedAt,
      },
    });
  }

  // 4. Blood Inventory (48)
  let bloodIdx = 0;
  for (const [hospitalId, counts] of Object.entries(DEMO_BLOOD_BY_HOSPITAL)) {
    for (let g = 0; g < BLOOD_GROUP_KEYS.length; g++) {
      const bloodGroup = BLOOD_GROUP_KEYS[g];
      const unitsAvailable = counts[g];
      const updatedAt = minsAgoDate(2 + (bloodIdx % 25));
      bloodIdx++;

      await prisma.bloodInventory.upsert({
        where: {
          hospitalId_bloodGroup: { hospitalId, bloodGroup },
        },
        update: {
          unitsAvailable,
          updatedAt,
        },
        create: {
          id: `demo-blood-${hospitalId}-${bloodGroup}`,
          hospitalId,
          bloodGroup,
          unitsAvailable,
          updatedAt,
        },
      });
    }
  }

  // 5. Lab Tests (24)
  for (const lab of DEMO_LAB_TESTS) {
    const prereqParts = [];
    if (lab.sampleType === 'Blood (fasting)') prereqParts.push('10-12 hr fasting');
    if (lab.homeCollection) prereqParts.push('Home collection available');
    prereqParts.push(`Rating ${lab.rating}/5`);
    if (lab.turnaroundHours === 0) prereqParts.push('Express 30 min report');

    await prisma.diagnosticTest.upsert({
      where: { id: lab.id },
      update: {
        hospitalId: lab.hospitalId,
        testName: lab.testName,
        category: lab.category,
        price: lab.price,
        turnaroundHours: lab.turnaroundHours,
        sampleType: lab.sampleType,
        prerequisites: prereqParts.join(' • '),
        available: true,
      },
      create: {
        id: lab.id,
        hospitalId: lab.hospitalId,
        testName: lab.testName,
        category: lab.category,
        price: lab.price,
        turnaroundHours: lab.turnaroundHours,
        sampleType: lab.sampleType,
        prerequisites: prereqParts.join(' • '),
        available: true,
      },
    });
  }

  // 6. Insurance Providers (8) & Hospital Links
  for (const ins of DEMO_INSURERS) {
    await prisma.insuranceProvider.upsert({
      where: { code: ins.code },
      update: {
        name: ins.name,
        contactPhone: ins.contactPhone,
        claimPortalUrl: ins.claimPortalUrl,
      },
      create: {
        id: ins.id,
        name: ins.name,
        code: ins.code,
        contactPhone: ins.contactPhone,
        claimPortalUrl: ins.claimPortalUrl,
      },
    });
  }

  for (const [hospitalId, insurerIds] of Object.entries(DEMO_INSURANCE_LINKS)) {
    const hosp = DEMO_HOSPITALS.find((h) => h.id === hospitalId);
    for (const insuranceProviderId of insurerIds) {
      await prisma.hospitalInsurance.upsert({
        where: {
          hospitalId_insuranceProviderId: { hospitalId, insuranceProviderId },
        },
        update: {
          isCashless: true,
          coverageDetails: `Pre-auth ${hosp?.preAuthTime || '~2 hours'} • Cashless IPD, ICU & Emergency covered`,
        },
        create: {
          id: `demo-hi-${hospitalId}-${insuranceProviderId}`,
          hospitalId,
          insuranceProviderId,
          isCashless: true,
          coverageDetails: `Pre-auth ${hosp?.preAuthTime || '~2 hours'} • Cashless IPD, ICU & Emergency covered`,
        },
      });
    }
  }

  // Print final counts
  const [hospitals, doctors, beds, blood, labs, insurers, links] = await Promise.all([
    prisma.hospital.count(),
    prisma.doctor.count(),
    prisma.bedAvailability.count(),
    prisma.bloodInventory.count(),
    prisma.diagnosticTest.count(),
    prisma.insuranceProvider.count(),
    prisma.hospitalInsurance.count(),
  ]);

  console.log('✅ Demo Seed Complete. Row counts:');
  console.table({ hospitals, doctors, beds, blood, labs, insurers, insuranceLinks: links });
}

main()
  .catch((err) => {
    console.error('❌ Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
