/**
 * Seeded mock dataset for JeevanSYNC Voice-First Coordination Prototype:
 * - 8 Hospitals (with live ICU beds, blood units per group, coordinates, lastUpdated)
 * - 6 Ambulances (ALS/BLS, vehicle numbers, coordinates, driver)
 * - 10 Doctors (specialties, hospitals, languages spoken, next slot)
 * - 10 Supported Indian Languages with Web Speech API locales
 */

export const SUPPORTED_LANGUAGES = [
  { code: 'hi', locale: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', aliases: ['hindi', 'hindee', 'हिन्दी', 'हिंदी', 'hinglish'] },
  { code: 'en', locale: 'en-IN', name: 'English', nativeName: 'English', aliases: ['english', 'angrezi', 'अंग्रेजी'] },
  { code: 'bn', locale: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', aliases: ['bengali', 'bangla', 'বাংলা', 'बंगाली'] },
  { code: 'ta', locale: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', aliases: ['tamil', 'தமிழ்', 'तमिल'] },
  { code: 'te', locale: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', aliases: ['telugu', 'తెలుగు', 'तेलुगु'] },
  { code: 'mr', locale: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', aliases: ['marathi', 'मराठी'] },
  { code: 'gu', locale: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', aliases: ['gujarati', 'gujrati', 'ગુજરાતી', 'गुजराती'] },
  { code: 'kn', locale: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', aliases: ['kannada', 'ಕನ್ನಡ', 'कन्नड़'] },
  { code: 'ml', locale: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', aliases: ['malayalam', 'മലയാളം', 'मलयालम'] },
  { code: 'pa', locale: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', aliases: ['punjabi', 'panjabi', 'ਪੰਜਾਬੀ', 'पंजाबी'] },
];

const minsAgo = (m) => new Date(Date.now() - m * 60 * 1000).toISOString();

export const MOCK_HOSPITALS = [
  {
    id: 'hosp-1',
    name: 'Max Super Speciality Hospital, Saket',
    area: 'Saket',
    aliases: ['saket', 'saaket', 'press enclave', 'south delhi', 'साकेत'],
    city: 'New Delhi',
    latitude: 28.5284,
    longitude: 77.2125,
    phone: '+91-11-26515151',
    icuBedsTotal: 24,
    icuBedsFree: 4,
    generalBedsFree: 18,
    lastUpdated: minsAgo(3),
    bloodUnits: { 'O-': 3, 'O+': 14, 'A+': 10, 'A-': 2, 'B+': 12, 'B-': 3, 'AB+': 6, 'AB-': 1 },
  },
  {
    id: 'hosp-2',
    name: 'AIIMS Trauma & Emergency Centre',
    area: 'Ansari Nagar / AIIMS',
    aliases: ['aiims', 'ansari nagar', 'green park', 'hauz khas', 'एम्स'],
    city: 'New Delhi',
    latitude: 28.5672,
    longitude: 77.2100,
    phone: '+91-11-26588700',
    icuBedsTotal: 40,
    icuBedsFree: 6,
    generalBedsFree: 22,
    lastUpdated: minsAgo(2),
    bloodUnits: { 'O-': 7, 'O+': 28, 'A+': 19, 'A-': 5, 'B+': 24, 'B-': 4, 'AB+': 11, 'AB-': 3 },
  },
  {
    id: 'hosp-3',
    name: 'Fortis Memorial Research Institute',
    area: 'Gurugram Sector 44',
    aliases: ['gurugram', 'gurgaon', 'sector 44', 'huda city', 'गुड़गांव'],
    city: 'Gurugram',
    latitude: 28.4595,
    longitude: 77.0725,
    phone: '+91-124-4962222',
    icuBedsTotal: 30,
    icuBedsFree: 5,
    generalBedsFree: 14,
    lastUpdated: minsAgo(5),
    bloodUnits: { 'O-': 4, 'O+': 16, 'A+': 12, 'A-': 2, 'B+': 15, 'B-': 2, 'AB+': 5, 'AB-': 2 },
  },
  {
    id: 'hosp-4',
    name: 'Apollo Hospital, Sarita Vihar',
    area: 'Sarita Vihar',
    aliases: ['sarita vihar', 'apollo', 'jasola', 'badarpur', 'सरिता विहार'],
    city: 'New Delhi',
    latitude: 28.5312,
    longitude: 77.2836,
    phone: '+91-11-26925858',
    icuBedsTotal: 28,
    icuBedsFree: 3,
    generalBedsFree: 11,
    lastUpdated: minsAgo(4),
    bloodUnits: { 'O-': 5, 'O+': 20, 'A+': 14, 'A-': 3, 'B+': 18, 'B-': 4, 'AB+': 7, 'AB-': 2 },
  },
  {
    id: 'hosp-5',
    name: 'Sir Ganga Ram Hospital',
    area: 'Rajendra Nagar',
    aliases: ['rajendra nagar', 'karol bagh', 'patel nagar', 'ganga ram', 'करोल बाग'],
    city: 'New Delhi',
    latitude: 28.6386,
    longitude: 77.1895,
    phone: '+91-11-25750000',
    icuBedsTotal: 26,
    icuBedsFree: 2,
    generalBedsFree: 9,
    lastUpdated: minsAgo(6),
    bloodUnits: { 'O-': 2, 'O+': 11, 'A+': 9, 'A-': 1, 'B+': 13, 'B-': 2, 'AB+': 4, 'AB-': 1 },
  },
  {
    id: 'hosp-6',
    name: 'Apollo Speciality Hospital, Anna Nagar',
    area: 'Anna Nagar',
    aliases: ['anna nagar', 'chennai', 'அண்ணா நகர்', 'अन्ना नगर'],
    city: 'Chennai',
    latitude: 13.0850,
    longitude: 80.2101,
    phone: '+91-44-26261111',
    icuBedsTotal: 22,
    icuBedsFree: 4,
    generalBedsFree: 15,
    lastUpdated: minsAgo(4),
    bloodUnits: { 'O-': 4, 'O+': 18, 'A+': 11, 'A-': 2, 'B+': 14, 'B-': 3, 'AB+': 6, 'AB-': 1 },
  },
  {
    id: 'hosp-7',
    name: 'KEM Hospital & Emergency Care',
    area: 'Parel',
    aliases: ['parel', 'mumbai', 'dadar', 'chawl', 'परेल', 'मुंबई'],
    city: 'Mumbai',
    latitude: 19.0022,
    longitude: 72.8421,
    phone: '+91-22-24107000',
    icuBedsTotal: 35,
    icuBedsFree: 5,
    generalBedsFree: 20,
    lastUpdated: minsAgo(2),
    bloodUnits: { 'O-': 6, 'O+': 25, 'A+': 17, 'A-': 4, 'B+': 21, 'B-': 5, 'AB+': 9, 'AB-': 2 },
  },
  {
    id: 'hosp-8',
    name: 'PMCH Emergency & Trauma Block',
    area: 'Ashok Rajpath',
    aliases: ['patna', 'bihar', 'ashok rajpath', 'pmch', 'पटना', 'बिहार'],
    city: 'Patna',
    latitude: 25.6207,
    longitude: 85.1604,
    phone: '+91-612-2300343',
    icuBedsTotal: 20,
    icuBedsFree: 3,
    generalBedsFree: 16,
    lastUpdated: minsAgo(7),
    bloodUnits: { 'O-': 3, 'O+': 15, 'A+': 8, 'A-': 2, 'B+': 12, 'B-': 2, 'AB+': 4, 'AB-': 1 },
  },
];

export const MOCK_AMBULANCES = [
  { id: 'amb-1', vehicleNumber: 'DL-01-EM-4412', type: 'ALS Cardiac ICU', driver: 'Ramesh Yadav', baseArea: 'Saket', latitude: 28.5245, longitude: 77.2066, status: 'AVAILABLE', phone: '+91-98110-44120' },
  { id: 'amb-2', vehicleNumber: 'DL-01-EM-7821', type: 'ALS Ventilator', driver: 'Suresh Kumar', baseArea: 'AIIMS / Green Park', latitude: 28.5620, longitude: 77.2080, status: 'AVAILABLE', phone: '+91-98110-78210' },
  { id: 'amb-3', vehicleNumber: 'HR-26-EM-1190', type: 'BLS Rapid Response', driver: 'Vikram Singh', baseArea: 'Gurugram Sector 44', latitude: 28.4610, longitude: 77.0750, status: 'AVAILABLE', phone: '+91-98110-11900' },
  { id: 'amb-4', vehicleNumber: 'TN-01-EM-3304', type: 'ALS Cardiac', driver: 'Karthik M', baseArea: 'Anna Nagar, Chennai', latitude: 13.0840, longitude: 80.2120, status: 'AVAILABLE', phone: '+91-98400-33040' },
  { id: 'amb-5', vehicleNumber: 'MH-01-EM-9055', type: 'ALS Trauma', driver: 'Santosh Pawar', baseArea: 'Parel, Mumbai', latitude: 19.0040, longitude: 72.8400, status: 'AVAILABLE', phone: '+91-98200-90550' },
  { id: 'amb-6', vehicleNumber: 'BR-01-EM-2208', type: 'BLS Emergency', driver: 'Manoj Tiwari', baseArea: 'Ashok Rajpath, Patna', latitude: 25.6190, longitude: 85.1580, status: 'AVAILABLE', phone: '+91-94310-22080' },
];

export const MOCK_DOCTORS = [
  { id: 'doc-1', name: 'Dr. Ananya Sen', specialty: 'Cardiology', hospitalId: 'hosp-1', hospitalName: 'Max Super Speciality Hospital, Saket', languages: ['Hindi', 'English', 'Bengali'], nextSlot: 'Today 11:30 AM', fee: 800 },
  { id: 'doc-2', name: 'Dr. Sameer Kulkarni', specialty: 'General Medicine', hospitalId: 'hosp-2', hospitalName: 'AIIMS Trauma & Emergency Centre', languages: ['Hindi', 'English', 'Marathi'], nextSlot: 'Today 12:00 PM', fee: 200 },
  { id: 'doc-3', name: 'Dr. Meenakshi Sundaram', specialty: 'Diabetology & General Medicine', hospitalId: 'hosp-6', hospitalName: 'Apollo Speciality Hospital, Anna Nagar', languages: ['Tamil', 'English'], nextSlot: 'Today 04:00 PM', fee: 600 },
  { id: 'doc-4', name: 'Dr. Harpreet Kaur', specialty: 'Pediatrics', hospitalId: 'hosp-5', hospitalName: 'Sir Ganga Ram Hospital', languages: ['Punjabi', 'Hindi', 'English'], nextSlot: 'Today 02:30 PM', fee: 700 },
  { id: 'doc-5', name: 'Dr.Venkatesh Rao', specialty: 'Pulmonology', hospitalId: 'hosp-3', hospitalName: 'Fortis Memorial Research Institute', languages: ['Telugu', 'Hindi', 'English'], nextSlot: 'Today 03:15 PM', fee: 900 },
  { id: 'doc-6', name: 'Dr. Priya Deshmukh', specialty: 'Obstetrics & Gynecology', hospitalId: 'hosp-7', hospitalName: 'KEM Hospital & Emergency Care', languages: ['Marathi', 'Hindi', 'English'], nextSlot: 'Today 01:00 PM', fee: 300 },
  { id: 'doc-7', name: 'Dr. Jignesh Patel', specialty: 'Orthopedics', hospitalId: 'hosp-4', hospitalName: 'Apollo Hospital, Sarita Vihar', languages: ['Gujarati', 'Hindi', 'English'], nextSlot: 'Today 05:00 PM', fee: 750 },
  { id: 'doc-8', name: 'Dr. Kavitha Gowda', specialty: 'Neurology', hospitalId: 'hosp-1', hospitalName: 'Max Super Speciality Hospital, Saket', languages: ['Kannada', 'English', 'Hindi'], nextSlot: 'Tomorrow 10:00 AM', fee: 1000 },
  { id: 'doc-9', name: 'Dr. Arjun Nair', specialty: 'Emergency Medicine', hospitalId: 'hosp-2', hospitalName: 'AIIMS Trauma & Emergency Centre', languages: ['Malayalam', 'English', 'Hindi'], nextSlot: 'Walk-in 24x7', fee: 150 },
  { id: 'doc-10', name: 'Dr. Arvind Jha', specialty: 'General Physician', hospitalId: 'hosp-8', hospitalName: 'PMCH Emergency & Trauma Block', languages: ['Hindi', 'Bhojpuri', 'English'], nextSlot: 'Today 11:00 AM', fee: 100 },
];

export const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};
