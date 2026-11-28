import { ENV } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { getAiProvider } from '../monika-ai/aiProvider.js';
import {
  SUPPORTED_LANGUAGES,
  MOCK_HOSPITALS,
  MOCK_AMBULANCES,
  MOCK_DOCTORS,
  calculateDistanceKm,
} from './voice.data.js';

// Mutable in-memory state for live prototype updates (hospitals + dispatches)
const liveHospitals = MOCK_HOSPITALS.map((h) => ({ ...h, bloodUnits: { ...h.bloodUnits } }));
const liveDispatches = [
  {
    id: 'DISP-1001',
    patient: 'Ramesh Kumar (58M)',
    symptoms: 'Chest pain & sweating',
    location: 'Saket Block J, New Delhi',
    language: 'hi',
    urgency: 'EMERGENCY',
    hospitalId: 'hosp-1',
    hospitalName: 'Max Super Speciality Hospital, Saket',
    icuBedsRemaining: 4,
    ambulanceNumber: 'DL-01-EM-4412',
    etaMinutes: 6,
    status: 'EN_ROUTE',
    channel: 'VOICE',
    whatsappSummary:
      'JeevanSYNC Alert: Ambulance DL-01-EM-4412 en route to Saket Block J (ETA 6 min) -> Max Super Speciality Hospital, Saket (ICU Bed reserved).',
    createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
  },
];

const RED_FLAG_KEYWORDS = [
  // English / Hinglish
  'chest pain', 'chest tightness', 'heart attack', 'can\'t breathe', 'cannot breathe',
  'trouble breathing', 'shortness of breath', 'breathing problem', 'unconscious', 'fainted',
  'not waking up', 'heavy bleeding', 'bleeding heavily', 'blood loss', 'stroke', 'paralysis',
  'face droop', 'slurred speech', 'severe accident', 'road accident', 'head injury',
  // Hindi / Hinglish
  'seene mein dard', 'seene me dard', 'sine me dard', 'chhati mein dard', 'dil ka dora',
  'saans nahi', 'saans lene', 'dam ghut', 'behosh', 'behoshi', 'khoon beh', 'bahut khoon',
  'lakwa', 'accident', 'hadisa', 'टक्कर', 'सीने में दर्द', 'सांस', 'बेहोश', 'खून', 'लकवा', 'एक्सीडेंट',
  // Tamil
  'நெஞ்சு வலி', 'மூச்சு', 'மயக்கம்', 'ரத்தம்',
  // Bengali
  'বুকে ব্যথা', 'শ্বাসকষ্ট', 'অজ্ঞান', 'রক্তপাত',
  // Marathi / Telugu / Kannada / Malayalam / Gujarati / Punjabi
  'છાતીમાં દુખાવो', 'छातीत दुखणे', 'గుండె నొప్పి', 'ಎದೆ ನೋವು', 'നെഞ്ചുവേദന', 'ਛਾਤੀ ਵਿੱਚ ਦਰਦ',
];

const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

const extractBloodGroup = (text = '') => {
  const t = text.toUpperCase();
  if (t.includes('O NEGATIVE') || t.includes('O-VE') || t.includes('O -')) return 'O-';
  if (t.includes('O POSITIVE') || t.includes('O+VE') || t.includes('O +')) return 'O+';
  if (t.includes('A NEGATIVE') || t.includes('A-VE')) return 'A-';
  if (t.includes('A POSITIVE') || t.includes('A+VE')) return 'A+';
  if (t.includes('B NEGATIVE') || t.includes('B-VE')) return 'B-';
  if (t.includes('B POSITIVE') || t.includes('B+VE')) return 'B+';
  if (t.includes('AB NEGATIVE') || t.includes('AB-VE')) return 'AB-';
  if (t.includes('AB POSITIVE') || t.includes('AB+VE')) return 'AB+';
  for (const bg of BLOOD_GROUPS) {
    if (t.includes(bg)) return bg;
  }
  return null;
};

export const detectLanguageSwitch = (transcript = '') => {
  const lower = transcript.toLowerCase().trim();
  const wantsSwitch =
    lower.includes('switch to') ||
    lower.includes('change language') ||
    lower.includes('speak in') ||
    lower.includes('bhasha') ||
    lower.includes('mein baat') ||
    lower.split(/\s+/).length <= 3;

  if (!wantsSwitch) return null;

  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang.aliases.some((alias) => lower.includes(alias.toLowerCase()))) {
      return lang;
    }
  }
  return null;
};

export const matchResources = ({ locationText = '', latitude, longitude, intent = 'AMBULANCE', bloodGroup = null, specialty = null }) => {
  const lowerLoc = (locationText || '').toLowerCase();

  // Fuzzy match hospital by area / alias
  let scoredHospitals = liveHospitals.map((h) => {
    let score = 0;
    let distanceKm = null;

    if (latitude != null && longitude != null) {
      distanceKm = calculateDistanceKm(latitude, longitude, h.latitude, h.longitude);
      score += Math.max(0, 50 - distanceKm);
    }

    if (lowerLoc) {
      if (h.name.toLowerCase().includes(lowerLoc) || h.area.toLowerCase().includes(lowerLoc)) {
        score += 100;
      } else if (h.aliases.some((a) => lowerLoc.includes(a.toLowerCase()) || a.toLowerCase().includes(lowerLoc))) {
        score += 90;
      } else if (lowerLoc.includes(h.city.toLowerCase())) {
        score += 40;
      }
    }

    // Prefer hospitals with free ICU beds or requested blood group
    if (intent === 'BLOOD' && bloodGroup) {
      const units = h.bloodUnits[bloodGroup] || 0;
      score += units > 0 ? 30 + units : -50;
    } else {
      score += h.icuBedsFree > 0 ? 25 : -40;
    }

    return { hospital: h, score, distanceKm };
  });

  scoredHospitals.sort((a, b) => b.score - a.score);
  const bestHospital = scoredHospitals[0]?.hospital || liveHospitals[0];

  // Check if two hospitals are very close in score (fuzzy ambiguity)
  const clarifyingOptions =
    scoredHospitals.length > 1 &&
    scoredHospitals[0].score > 0 &&
    Math.abs(scoredHospitals[0].score - scoredHospitals[1].score) <= 5
      ? [scoredHospitals[0].hospital.name, scoredHospitals[1].hospital.name]
      : [];

  // Nearest available ambulance to the matched hospital or user coordinates
  const refLat = latitude ?? bestHospital.latitude;
  const refLon = longitude ?? bestHospital.longitude;

  const ambulancesWithEta = MOCK_AMBULANCES.filter((a) => a.status === 'AVAILABLE').map((amb) => {
    const dist = calculateDistanceKm(refLat, refLon, amb.latitude, amb.longitude);
    const etaMinutes = Math.max(4, Math.min(22, Math.round(dist * 2.2 + 3)));
    return { ...amb, distanceKm: dist, etaMinutes };
  });
  ambulancesWithEta.sort((a, b) => a.distanceKm - b.distanceKm);
  const bestAmbulance = ambulancesWithEta[0] || { ...MOCK_AMBULANCES[0], etaMinutes: 7, distanceKm: 2.1 };

  // Doctor match if intent is DOCTOR
  let matchedDoctor = null;
  if (intent === 'DOCTOR' || specialty) {
    const specLower = (specialty || '').toLowerCase();
    matchedDoctor =
      MOCK_DOCTORS.find(
        (d) =>
          (specLower && d.specialty.toLowerCase().includes(specLower)) ||
          d.hospitalId === bestHospital.id
      ) || MOCK_DOCTORS[0];
  }

  return {
    matchedHospital: bestHospital,
    matchedAmbulance: bestAmbulance,
    matchedDoctor,
    clarifyingOptions,
  };
};

const VOICE_LLM_SYSTEM_PROMPT = `
You are MonikaCare AI, the voice-first healthcare coordinator for JeevanSYNC in India.
Users may speak in Hindi, Hinglish, English, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, or rural dialects (Bhojpuri, Haryanvi, Tamil slang).

CRITICAL RULES:
1. Return ONLY valid JSON matching this exact schema:
{
  "language": "hi|en|bn|ta|te|mr|gu|kn|ml|pa",
  "intent": "AMBULANCE|ICU_BED|BLOOD|DOCTOR|GENERAL",
  "symptoms": "short normalized summary of symptoms or request",
  "patient": "who needs help (e.g. Father, Self, Child) or null",
  "location": "area, landmark, or city mentioned or null",
  "urgency": "EMERGENCY|URGENT|ROUTINE",
  "missing_fields": ["location"] or [],
  "reply_text": "calm, short, simple reply in the user's dominant language (keep familiar English words like ambulance, ICU, blood). NO medical jargon. NEVER diagnose.",
  "blood_group": "O-|O+|A+|A-|B+|B-|AB+|AB-|null",
  "specialty": "Cardiology|General Medicine|Diabetology|Pediatrics|etc or null"
}
2. RED-FLAG CHECK FIRST: chest pain, trouble breathing, unconsciousness, heavy bleeding, stroke signs, severe accident -> set urgency="EMERGENCY", intent="AMBULANCE", skip all non-critical questions, and only ask for location if missing.
3. Ask for ONLY ONE missing detail at a time, in AT MOST 10 simple words (usually location).
4. Normalize phonetic/dialect spellings (e.g. "saaket"->"Saket", "chhati me dard"->"chest pain").
5. Repeat back key facts (patient, place) calmly so the user can correct them.
`;

const buildFallbackUnderstanding = ({ transcript, language = 'hi', history = [], locationHint = '' }) => {
  const combinedText = [...history.map((h) => h.text || ''), transcript].join(' ').trim();
  const lower = combinedText.toLowerCase();

  // Detect red flags first
  const hasRedFlag = RED_FLAG_KEYWORDS.some((kw) => lower.includes(kw));

  // Detect blood group
  const bloodGroup = extractBloodGroup(combinedText);

  // Detect intent
  let intent = 'AMBULANCE';
  if (hasRedFlag || lower.includes('ambulance') || lower.includes('एम्बुलेंस') || lower.includes('ஆம்புலன்ஸ்')) {
    intent = 'AMBULANCE';
  } else if (bloodGroup || lower.includes('blood') || lower.includes('khoon') || lower.includes('रक्त') || lower.includes('ரத்தம்')) {
    intent = 'BLOOD';
  } else if (lower.includes('icu') || lower.includes('bed') || lower.includes('बेड')) {
    intent = 'ICU_BED';
  } else if (
    lower.includes('doctor') ||
    lower.includes('appointment') ||
    lower.includes('डாக்டர்') ||
    lower.includes('डॉक्टर') ||
    lower.includes('டாக்டர்') ||
    lower.includes('sugar') ||
    lower.includes('diabetes') ||
    lower.includes('சர்க்கரை') ||
    lower.includes('fever') ||
    lower.includes('bukhar')
  ) {
    intent = 'DOCTOR';
  }

  // Detect patient
  let patient = null;
  if (/papa|pitaji|pita|father|dad|বাবা|அப்பா|వండ్రి|वडील/i.test(lower)) patient = 'Father';
  else if (/maa|mummy|mother|mom|माँ|அம்மா/i.test(lower)) patient = 'Mother';
  else if (/bacha|baccha|child|beta|beti|son|daughter|बच्चा/i.test(lower)) patient = 'Child';
  else if (/mera|mujhe|main|my|me|i |எனக்கு/i.test(lower)) patient = 'Self';

  // Detect location from known hospital aliases or common Indian areas
  let location = locationHint || null;
  if (!location) {
    for (const h of liveHospitals) {
      if (h.aliases.some((a) => lower.includes(a.toLowerCase()))) {
        location = h.area;
        break;
      }
    }
  }

  // Detect specialty for doctor
  let specialty = null;
  if (/sugar|diabetes|சர்க்கரை/i.test(lower)) specialty = 'Diabetology';
  else if (/heart|chest|cardio/i.test(lower)) specialty = 'Cardiology';
  else if (/child|bacha|pediatric/i.test(lower)) specialty = 'Pediatrics';
  else if (intent === 'DOCTOR') specialty = 'General Medicine';

  const urgency = hasRedFlag || intent === 'AMBULANCE' ? 'EMERGENCY' : intent === 'BLOOD' || intent === 'ICU_BED' ? 'URGENT' : 'ROUTINE';

  const missing_fields = [];
  if (!location) missing_fields.push('location');

  // Craft calm, short reply in dominant language
  let reply_text = '';
  const isHindiOrHinglish = language === 'hi' || /hai|mein|ko|dard|chahiye|bhejo|पता|सीने/i.test(transcript);
  const isTamil = language === 'ta' || /[\u0B80-\u0BFF]/.test(transcript);

  if (missing_fields.includes('location')) {
    if (isTamil) {
      reply_text = 'புரிந்தது. உங்கள் இடம் எங்கே? GPS அல்லது பகுதியைச் சொல்லுங்கள்.';
    } else if (isHindiOrHinglish) {
      reply_text = hasRedFlag
        ? 'Samajh gaya, yeh emergency hai. Aap kahan hain? Location ya GPS batayein.'
        : 'Samajh gaya. Aap kahan hain? Apna area ya GPS batayein.';
    } else {
      reply_text = hasRedFlag
        ? 'Understood, this looks urgent. Where are you right now? Share area or GPS.'
        : 'Got it. Where are you located? Tap GPS or say your area.';
    }
  } else {
    const patientLabel = patient || 'patient';
    if (intent === 'AMBULANCE') {
      reply_text = isHindiOrHinglish
        ? `Samajh gaya. Yeh emergency lag rahi hai. Main ${location} ke paas ambulance aur ICU bed dhoondh raha hoon. Kya main abhi bhej doon? Haan ya nahi bolein.`
        : isTamil
        ? `புரிந்தது. ${location} அருகே ஆம்புலன்ஸ் மற்றும் ICU படுக்கை தயார். உடனே அனுப்பவா? ஆம் அல்லது இல்லை சொல்லுங்கள்.`
        : `Understood. Finding an ambulance and free ICU bed near ${location} for ${patientLabel}. Shall I send the ambulance? Say yes or no.`;
    } else if (intent === 'BLOOD') {
      const bg = bloodGroup || 'required';
      reply_text = isHindiOrHinglish
        ? `${location} ke paas ${bg} blood units mil gaye hain. Kya main blood unit reserve kar doon? Haan ya nahi bolein.`
        : `Found ${bg} blood units near ${location}. Shall I reserve this blood unit? Say yes or no.`;
    } else if (intent === 'DOCTOR') {
      reply_text = isTamil
        ? `${location} அருகே டாக்டர் அப்பாயின்ட்மென்ட் தயார். உறுதிப்படுத்தவா? ஆம் சொல்லுங்கள்.`
        : isHindiOrHinglish
        ? `${location} ke paas doctor slot mil gaya hai. Kya main booking confirm kar doon? Haan ya nahi bolein.`
        : `Found a ${specialty || 'doctor'} slot near ${location}. Shall I confirm the appointment? Say yes or no.`;
    } else {
      reply_text = `Found ICU bed availability near ${location}. Shall I hold a bed or send an ambulance? Say yes or no.`;
    }
  }

  return {
    language: isTamil ? 'ta' : isHindiOrHinglish ? 'hi' : language || 'en',
    intent,
    symptoms: transcript.trim(),
    patient: patient || 'Patient',
    location,
    urgency,
    missing_fields,
    reply_text,
    red_flag: hasRedFlag,
    blood_group: bloodGroup,
    specialty,
  };
};

export const understandVoiceTranscript = async ({ transcript, language = 'hi', history = [], locationHint = '', latitude = null, longitude = null }) => {
  // 1. Check if user asked to switch language by voice
  const switchedLang = detectLanguageSwitch(transcript);
  if (switchedLang) {
    return {
      language: switchedLang.code,
      switchedLanguage: switchedLang,
      intent: 'LANGUAGE_SWITCH',
      symptoms: '',
      patient: null,
      location: locationHint || null,
      urgency: 'ROUTINE',
      missing_fields: [],
      reply_text: `Switched to ${switchedLang.name} (${switchedLang.nativeName}). Tap and speak how I can help.`,
      red_flag: false,
    };
  }

  let parsed = null;

  // 2. Try Gemini LLM if configured
  if (ENV.AI_PROVIDER === 'gemini' && ENV.GEMINI_API_KEY) {
    try {
      const provider = getAiProvider();
      const messages = [
        ...history.slice(-4).map((h) => ({ role: h.role || 'user', content: h.text || '' })),
        { role: 'user', content: `Current selected language: ${language}. Location hint: ${locationHint || 'none'}. User said: "${transcript}"` },
      ];
      const raw = await provider.generateResponse({
        systemPrompt: VOICE_LLM_SYSTEM_PROMPT,
        messages,
        temperature: 0.1,
      });
      const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (err) {
      logger.warn('Voice LLM fallback triggered:', { error: err.message });
    }
  }

  // 3. Fallback / deterministic red-flag enforcement
  const fallback = buildFallbackUnderstanding({ transcript, language, history, locationHint });
  const result = parsed
    ? {
        language: parsed.language || fallback.language,
        intent: parsed.intent || fallback.intent,
        symptoms: parsed.symptoms || fallback.symptoms,
        patient: parsed.patient || fallback.patient,
        location: parsed.location || fallback.location,
        urgency: fallback.red_flag ? 'EMERGENCY' : parsed.urgency || fallback.urgency,
        missing_fields: Array.isArray(parsed.missing_fields) ? parsed.missing_fields : fallback.missing_fields,
        reply_text: parsed.reply_text || fallback.reply_text,
        red_flag: fallback.red_flag || parsed.urgency === 'EMERGENCY',
        blood_group: parsed.blood_group || fallback.blood_group,
        specialty: parsed.specialty || fallback.specialty,
      }
    : fallback;

  // 4. Match nearest hospital / ambulance / blood / doctor
  const matches = matchResources({
    locationText: result.location || locationHint || '',
    latitude,
    longitude,
    intent: result.intent,
    bloodGroup: result.blood_group,
    specialty: result.specialty,
  });

  return {
    ...result,
    ...matches,
  };
};

export const getResources = () => ({
  languages: SUPPORTED_LANGUAGES,
  hospitals: liveHospitals,
  ambulances: MOCK_AMBULANCES,
  doctors: MOCK_DOCTORS,
});

export const createDispatch = (payload) => {
  const hospital = liveHospitals.find((h) => h.id === payload.hospitalId) || liveHospitals[0];
  if (hospital && hospital.icuBedsFree > 0 && payload.intent !== 'DOCTOR') {
    hospital.icuBedsFree = Math.max(0, hospital.icuBedsFree - 1);
    hospital.lastUpdated = new Date().toISOString();
  }

  const id = `DISP-${Math.floor(1000 + Math.random() * 9000)}`;
  const etaMinutes = payload.etaMinutes || 6;
  const ambulanceNumber = payload.ambulanceNumber || 'DL-01-EM-4412';

  const whatsappSummary =
    payload.whatsappSummary ||
    `JeevanSYNC Emergency Update: ${payload.intent === 'DOCTOR' ? 'Appointment confirmed' : `Ambulance ${ambulanceNumber} dispatched (ETA ${etaMinutes} mins)`} for ${payload.patient || 'Patient'} at ${payload.location || hospital.area}. Hospital: ${hospital.name}. If condition worsens, call 112.`;

  const record = {
    id,
    patient: payload.patient || 'Patient',
    symptoms: payload.symptoms || 'Emergency assistance requested',
    location: payload.location || hospital.area,
    language: payload.language || 'hi',
    urgency: payload.urgency || 'EMERGENCY',
    intent: payload.intent || 'AMBULANCE',
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    icuBedsRemaining: hospital.icuBedsFree,
    ambulanceNumber,
    etaMinutes,
    status: 'DISPATCHED',
    channel: payload.channel || 'VOICE',
    whatsappSummary,
    createdAt: new Date().toISOString(),
  };

  liveDispatches.unshift(record);
  return record;
};

export const listDispatches = () => liveDispatches;

export const updateDispatchStatus = (id, status) => {
  const item = liveDispatches.find((d) => d.id === id);
  if (!item) return null;
  item.status = status;
  return item;
};

export const updateHospitalIcuBeds = (hospitalId, icuBedsFree) => {
  const hospital = liveHospitals.find((h) => h.id === hospitalId);
  if (!hospital) return null;
  hospital.icuBedsFree = Math.max(0, Number(icuBedsFree));
  hospital.lastUpdated = new Date().toISOString();
  return hospital;
};
