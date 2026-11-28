import {
  DEMO_HOSPITALS,
  DEMO_DOCTORS,
  DEMO_BEDS,
  BLOOD_GROUP_KEYS,
  DEMO_BLOOD_BY_HOSPITAL,
  DEMO_LAB_TESTS,
  DEMO_INSURERS,
  DEMO_INSURANCE_LINKS,
} from '../../prisma/seed-data.js';

const ALL_HALF_HOUR_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
];

const minsAgoIso = (m) => new Date(Date.now() - m * 60 * 1000).toISOString();

const hospitalMap = Object.fromEntries(DEMO_HOSPITALS.map((h) => [h.id, h]));

export const getFallbackHospitals = (city = null) => {
  const c = (city || '').toLowerCase();
  return DEMO_HOSPITALS.filter((h) => !c || h.city.toLowerCase().includes(c)).map((h) => ({
    ...h,
    isVerified: true,
    bedAvailability: DEMO_BEDS.filter((b) => b.hospitalId === h.id).map((b) => ({
      id: `demo-bed-${b.hospitalId}-${b.wardType}`,
      ...b,
      updatedAt: minsAgoIso(5),
    })),
  }));
};

export const getFallbackDoctors = ({ hospitalId, specialty, city } = {}) => {
  const spec = (specialty || '').toLowerCase();
  const c = (city || '').toLowerCase();

  return DEMO_DOCTORS.map((doc, idx) => {
    const hosp = hospitalMap[doc.hospitalId];
    const today = new Date();
    const dateKey = today.toISOString().split('T')[0];
    const firstOpen = ALL_HALF_HOUR_SLOTS.find((_, sIdx) => (sIdx + idx) % 4 !== 0) || '09:30';
    return {
      ...doc,
      isActive: true,
      nextAvailableSlot: `${dateKey} ${firstOpen}`,
      user: { id: `demo-user-${doc.id}`, name: doc.name, phone: doc.phone, email: doc.email },
      hospital: { id: hosp.id, name: hosp.name, city: hosp.city, address: hosp.address },
    };
  }).filter((d) => {
    if (hospitalId && d.hospitalId !== hospitalId) return false;
    if (spec && !d.specialty.toLowerCase().includes(spec)) return false;
    if (c && !d.hospital.city.toLowerCase().includes(c)) return false;
    return true;
  });
};

export const getFallbackDoctorSlots = (doctorId, dateString) => {
  const docIdx = Math.max(0, DEMO_DOCTORS.findIndex((d) => d.id === doctorId));
  const slotCount = 6 + (docIdx % 5);
  const d = new Date(dateString || Date.now());
  const offset = Math.abs(d.getDate()) % 7;
  const slots = [];
  for (let i = 0; i < slotCount; i++) {
    const time = ALL_HALF_HOUR_SLOTS[(i + docIdx) % ALL_HALF_HOUR_SLOTS.length];
    slots.push({ time, available: (i + offset + docIdx) % 4 !== 0 });
  }
  return slots.sort((a, b) => a.time.localeCompare(b.time));
};

export const getFallbackBeds = ({ city, wardType } = {}) => {
  const c = (city || '').toLowerCase();
  return DEMO_BEDS.map((b, idx) => {
    const hosp = hospitalMap[b.hospitalId];
    const availableBeds = Math.max(0, b.totalBeds - b.occupiedBeds);
    const occupancyRate = b.totalBeds > 0 ? Math.round((b.occupiedBeds / b.totalBeds) * 100) : 0;
    return {
      id: `demo-bed-${b.hospitalId}-${b.wardType}`,
      ...b,
      availableBeds,
      occupancyRate,
      updatedAt: minsAgoIso(1 + (idx % 28)),
      hospital: hosp,
    };
  }).filter((b) => {
    if (wardType && b.wardType !== wardType) return false;
    if (c && !b.hospital.city.toLowerCase().includes(c)) return false;
    return true;
  });
};

export const getFallbackBlood = ({ bloodGroup, city, minUnits = 0 } = {}) => {
  const c = (city || '').toLowerCase();
  const rows = [];
  let idx = 0;
  for (const [hospitalId, counts] of Object.entries(DEMO_BLOOD_BY_HOSPITAL)) {
    const hosp = hospitalMap[hospitalId];
    for (let g = 0; g < BLOOD_GROUP_KEYS.length; g++) {
      const bg = BLOOD_GROUP_KEYS[g];
      const unitsAvailable = counts[g];
      idx++;
      if (unitsAvailable < minUnits) continue;
      if (bloodGroup && bg !== bloodGroup) continue;
      if (c && !hosp.city.toLowerCase().includes(c)) continue;
      rows.push({
        id: `demo-blood-${hospitalId}-${bg}`,
        hospitalId,
        bloodGroup: bg,
        unitsAvailable,
        updatedAt: minsAgoIso(2 + (idx % 25)),
        hospital: hosp,
      });
    }
  }
  return rows;
};

export const getFallbackDiagnostics = ({ query, category, city, maxPrice, sortBy = 'price_asc' } = {}) => {
  const q = (query || '').toLowerCase();
  const c = (city || '').toLowerCase();
  const rows = DEMO_LAB_TESTS.map((lab) => {
    const hosp = hospitalMap[lab.hospitalId];
    const prereqParts = [];
    if (lab.sampleType === 'Blood (fasting)') prereqParts.push('10-12 hr fasting');
    if (lab.homeCollection) prereqParts.push('Home collection available');
    prereqParts.push(`Rating ${lab.rating}/5`);
    if (lab.turnaroundHours === 0) prereqParts.push('Express 30 min report');
    return {
      ...lab,
      available: true,
      prerequisites: prereqParts.join(' • '),
      hospital: hosp,
    };
  }).filter((t) => {
    if (q && !t.testName.toLowerCase().includes(q)) return false;
    if (category && t.category !== category) return false;
    if (maxPrice && t.price > maxPrice) return false;
    if (c && !t.hospital.city.toLowerCase().includes(c)) return false;
    return true;
  });

  if (sortBy === 'price_desc') rows.sort((a, b) => b.price - a.price);
  else if (sortBy === 'turnaround_asc') rows.sort((a, b) => a.turnaroundHours - b.turnaroundHours);
  else if (sortBy === 'name_asc') rows.sort((a, b) => a.testName.localeCompare(b.testName));
  else rows.sort((a, b) => a.price - b.price);

  return rows;
};

export const getFallbackDiagnosticCategories = () => ['Hematology', 'Biochemistry', 'Imaging'];

export const getFallbackInsuranceProviders = () =>
  DEMO_INSURERS.map((ins) => ({
    ...ins,
    _count: {
      hospitals: Object.values(DEMO_INSURANCE_LINKS).filter((ids) => ids.includes(ins.id)).length,
    },
  }));

export const getFallbackInsuranceCheck = ({ hospitalId, providerId, isCashless } = {}) => {
  const insMap = Object.fromEntries(DEMO_INSURERS.map((i) => [i.id, i]));
  const rows = [];
  for (const [hospId, insIds] of Object.entries(DEMO_INSURANCE_LINKS)) {
    const hosp = hospitalMap[hospId];
    for (const insId of insIds) {
      if (hospitalId && hospId !== hospitalId) continue;
      if (providerId && insId !== providerId) continue;
      if (isCashless === false) continue;
      rows.push({
        id: `demo-hi-${hospId}-${insId}`,
        hospitalId: hospId,
        insuranceProviderId: insId,
        isCashless: true,
        coverageDetails: `Pre-auth ${hosp.preAuthTime} • Cashless IPD, ICU & Emergency covered`,
        hospital: hosp,
        insuranceProvider: insMap[insId],
      });
    }
  }
  return rows;
};
