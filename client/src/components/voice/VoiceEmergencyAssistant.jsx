import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Ambulance,
  Layers,
  Droplet,
  Stethoscope,
  MapPin,
  Volume2,
  CheckCircle2,
  AlertTriangle,
  PhoneCall,
  Send,
  ShieldCheck,
  Sparkles,
  Radio,
  Copy,
  Check,
  Clock,
  RefreshCw,
} from 'lucide-react';
import api from '../../services/api';
import {
  VOICE_LANGUAGES,
  AFFIRMATIVE_WORDS,
  NEGATIVE_WORDS,
  DEMO_SCENARIOS,
} from '../../utils/voiceLanguages';

const formatTimeAgo = (iso) => {
  if (!iso) return 'just now';
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return `${mins} min${mins > 1 ? 's' : ''} ago`;
};

export const VoiceEmergencyAssistant = ({ onOpenAmbulanceModal }) => {
  const [selectedLang, setSelectedLang] = useState(VOICE_LANGUAGES[0]); // Default Hindi
  const [step, setStep] = useState('IDLE'); // IDLE | LISTENING | PROCESSING | NEED_INFO | CONFIRM | DISPATCHED | FALLBACK_TEXT
  const [transcript, setTranscript] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [confidence, setConfidence] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [simulateNoisy, setSimulateNoisy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [history, setHistory] = useState([]);
  const [understanding, setUnderstanding] = useState(null);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [gpsCoords, setGpsCoords] = useState(null);
  const [copiedWhatsapp, setCopiedWhatsapp] = useState(false);

  const recognitionRef = useRef(null);
  const mediaStreamRef = useRef(null);

  useEffect(() => {
    return () => {
      stopRecognition();
    };
  }, []);

  const speakText = (text, locale = selectedLang.locale) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = locale;
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on unsupported browsers
    }
  };

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const processTranscript = async (spokenText, { isConfirmTurn = false, langOverride = null } = {}) => {
    const activeLang = langOverride || selectedLang;
    const cleanText = spokenText.trim();
    if (!cleanText) return;

    // Check if we are waiting for YES / NO confirmation
    if (isConfirmTurn && understanding) {
      const lower = cleanText.toLowerCase();
      if (AFFIRMATIVE_WORDS.some((w) => lower.includes(w.toLowerCase()))) {
        await handleConfirmDispatch();
        return;
      }
      if (NEGATIVE_WORDS.some((w) => lower.includes(w.toLowerCase()))) {
        setStep('IDLE');
        setUnderstanding(null);
        setStatusMessage('Cancelled. Tap the mic anytime to start again.');
        return;
      }
    }

    setStep('PROCESSING');
    setStatusMessage('Understanding your request...');

    try {
      const res = await api.post('/voice/understand', {
        transcript: cleanText,
        language: activeLang.code,
        history,
        locationHint: understanding?.location || '',
        latitude: gpsCoords?.latitude ?? null,
        longitude: gpsCoords?.longitude ?? null,
      });

      if (!res.success || !res.data) {
        throw new Error('Could not process voice request');
      }

      const data = res.data;

      // Handle voice language switch
      if (data.intent === 'LANGUAGE_SWITCH' && data.switchedLanguage) {
        const matched = VOICE_LANGUAGES.find((l) => l.code === data.switchedLanguage.code);
        if (matched) setSelectedLang(matched);
        setStatusMessage(data.reply_text);
        speakText(data.reply_text, matched?.locale || activeLang.locale);
        setStep('IDLE');
        return;
      }

      setHistory((prev) => [
        ...prev,
        { role: 'user', text: cleanText },
        { role: 'assistant', text: data.reply_text },
      ]);
      setUnderstanding(data);
      setRetryCount(0);

      // Speak reply aloud
      const replyLangObj = VOICE_LANGUAGES.find((l) => l.code === data.language) || activeLang;
      speakText(data.reply_text, replyLangObj.locale);

      if (data.missing_fields && data.missing_fields.length > 0) {
        setStep('NEED_INFO');
        setStatusMessage(data.reply_text);
      } else {
        setStep('CONFIRM');
        setStatusMessage(data.reply_text);
      }
    } catch (err) {
      setStep('FALLBACK_TEXT');
      setStatusMessage('Network hiccup. Please tap an icon below or type your request.');
    }
  };

  const handleLowConfidenceOrSilence = () => {
    const nextRetry = retryCount + 1;
    setRetryCount(nextRetry);
    speakText(selectedLang.couldNotHear, selectedLang.locale);

    if (nextRetry >= 2) {
      setStep('FALLBACK_TEXT');
      setStatusMessage(`${selectedLang.couldNotHear} — Use the quick buttons or type below.`);
    } else {
      setStep('IDLE');
      setStatusMessage(`${selectedLang.couldNotHear} (Retry ${nextRetry}/2)`);
    }
  };

  const startListening = async ({ isConfirmTurn = false } = {}) => {
    setTranscript('');
    setConfidence(null);

    // If "Simulate noisy environment" demo toggle is ON, trigger low-confidence recovery
    if (simulateNoisy) {
      setStep('LISTENING');
      setConfidence(24);
      setTranscript('... (background traffic noise) ...');
      setTimeout(() => {
        handleLowConfidenceOrSilence();
      }, 1100);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setStep('FALLBACK_TEXT');
      setStatusMessage('Voice recognition is not supported in this browser. Please type or tap an icon below.');
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      }
    } catch {
      // Proceed even if mic constraints cannot be pre-acquired; SpeechRecognition will prompt
    }

    const recognition = new SpeechRecognition();
    recognition.lang = selectedLang.locale;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let finalTranscript = '';
    let lastConfidence = 0.85;

    setStep('LISTENING');
    setStatusMessage(selectedLang.listening);

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript;
          if (typeof res[0].confidence === 'number' && res[0].confidence > 0) {
            lastConfidence = res[0].confidence;
          }
        } else {
          interim += res[0].transcript;
        }
      }
      setTranscript(finalTranscript || interim);
      setConfidence(Math.round(lastConfidence * 100));
    };

    recognition.onerror = () => {
      stopRecognition();
      handleLowConfidenceOrSilence();
    };

    recognition.onend = () => {
      stopRecognition();
      if (!finalTranscript.trim() || lastConfidence < 0.4) {
        handleLowConfidenceOrSilence();
      } else {
        processTranscript(finalTranscript, { isConfirmTurn });
      }
    };

    recognition.start();
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      processTranscript('Near Saket, New Delhi');
      return;
    }
    setStatusMessage('Detecting your GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        setGpsCoords(coords);
        processTranscript(`GPS location (${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)})`);
      },
      () => {
        processTranscript('Near AIIMS, New Delhi');
      },
      { timeout: 5000 }
    );
  };

  const handleConfirmDispatch = async () => {
    if (!understanding) return;
    setStep('PROCESSING');
    try {
      const hosp = understanding.matchedHospital;
      const amb = understanding.matchedAmbulance;
      const res = await api.post('/voice/dispatch', {
        patient: understanding.patient || 'Patient',
        symptoms: understanding.symptoms,
        location: understanding.location || hosp?.area || 'Detected Location',
        language: understanding.language || selectedLang.code,
        urgency: understanding.urgency || 'EMERGENCY',
        intent: understanding.intent || 'AMBULANCE',
        hospitalId: hosp?.id,
        ambulanceNumber: amb?.vehicleNumber,
        etaMinutes: amb?.etaMinutes || 6,
        channel: 'VOICE',
      });

      if (res.success && res.data) {
        setDispatchResult(res.data);
        setStep('DISPATCHED');
        const spokenSummary = `${res.data.whatsappSummary} ${selectedLang.call112}`;
        speakText(spokenSummary, selectedLang.locale);
      }
    } catch {
      setStep('CONFIRM');
      setStatusMessage('Could not dispatch right now. Please call 112 immediately.');
    }
  };

  const runDemoScenario = (scenario) => {
    const langObj = VOICE_LANGUAGES.find((l) => l.code === scenario.languageCode) || VOICE_LANGUAGES[0];
    setSelectedLang(langObj);
    setTranscript(scenario.transcript);
    setConfidence(96);
    setRetryCount(0);
    setDispatchResult(null);
    setUnderstanding(null);
    setHistory([]);
    processTranscript(scenario.transcript, { langOverride: langObj });
  };

  const resetFlow = () => {
    stopRecognition();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setStep('IDLE');
    setTranscript('');
    setTypedInput('');
    setConfidence(null);
    setRetryCount(0);
    setStatusMessage('');
    setHistory([]);
    setUnderstanding(null);
    setDispatchResult(null);
  };

  const copyWhatsapp = () => {
    if (!dispatchResult?.whatsappSummary) return;
    navigator.clipboard?.writeText(dispatchResult.whatsappSummary);
    setCopiedWhatsapp(true);
    setTimeout(() => setCopiedWhatsapp(false), 2000);
  };

  return (
    <section className="bg-white rounded-3xl border-2 border-emerald-200 shadow-xl p-5 sm:p-8 space-y-6">
      {/* Top Bar: Title + Noisy Toggle + Dispatcher Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border border-emerald-200">
            <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
            <span>Voice-First Care • 10 Languages</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5">
            Speak Once. Help Starts Moving.
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl text-xs font-bold text-amber-900 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={simulateNoisy}
              onChange={(e) => setSimulateNoisy(e.target.checked)}
              className="rounded text-amber-600 focus:ring-amber-500 min-h-0"
            />
            <span>Simulate noisy environment</span>
          </label>
          <Link
            to="/dispatcher"
            className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors"
          >
            <Ambulance className="w-4 h-4 text-red-400" />
            <span>Dispatcher Screen</span>
          </Link>
        </div>
      </div>

      {/* 10-Language Selector */}
      <div className="space-y-1.5">
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          Tap or say your language (Hinglish & mixed speech supported)
        </p>
        <div className="flex flex-wrap gap-2">
          {VOICE_LANGUAGES.map((lang) => {
            const active = selectedLang.code === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setSelectedLang(lang)}
                className={`px-3 py-2 rounded-xl text-sm font-bold transition-all border ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/20'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'
                }`}
              >
                {lang.nativeName}
                <span className="ml-1 text-[11px] opacity-80">({lang.name})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Voice Interaction Stage */}
      <div className="bg-slate-50 rounded-3xl border border-slate-200 p-5 sm:p-8 flex flex-col items-center text-center space-y-5">
        {/* Step 1 / IDLE or LISTENING: Huge Pulsing Mic Button */}
        {(step === 'IDLE' || step === 'LISTENING') && (
          <>
            <button
              type="button"
              onClick={() => (step === 'LISTENING' ? stopRecognition() : startListening())}
              className={`w-32 h-32 sm:w-36 sm:h-36 rounded-full flex flex-col items-center justify-center text-white shadow-2xl transition-all active:scale-95 ${
                step === 'LISTENING'
                  ? 'bg-[#C8372D] ring-8 ring-red-200 animate-pulse'
                  : 'bg-[#059669] hover:bg-emerald-700 ring-8 ring-emerald-100'
              }`}
              aria-label={selectedLang.tapToSpeak}
            >
              {step === 'LISTENING' ? (
                <MicOff className="w-12 h-12 mb-1" />
              ) : (
                <Mic className="w-12 h-12 mb-1" />
              )}
              <span className="text-xs font-black uppercase tracking-wider">
                {step === 'LISTENING' ? 'STOP' : 'SPEAK'}
              </span>
            </button>

            <div className="space-y-1">
              <p className="text-2xl sm:text-3xl font-black text-slate-900">
                {step === 'LISTENING' ? selectedLang.listening : selectedLang.tapToSpeak}
              </p>
              {statusMessage && (
                <p className="text-sm font-bold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl inline-block">
                  {statusMessage}
                </p>
              )}
            </div>

            {/* Animated Waveform + Confidence Indicator */}
            {step === 'LISTENING' && (
              <div className="w-full max-w-lg space-y-3">
                <div className="flex items-center justify-center gap-1.5 h-10">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((bar) => (
                    <span
                      key={bar}
                      className="w-2 bg-emerald-600 rounded-full animate-bounce"
                      style={{
                        height: `${16 + ((bar * 7) % 24)}px`,
                        animationDelay: `${bar * 80}ms`,
                      }}
                    />
                  ))}
                </div>
                {confidence !== null && (
                  <div className="inline-flex items-center gap-2 text-xs font-bold px-3 py-1 rounded-full bg-white border border-slate-200">
                    <span>Mic Confidence:</span>
                    <span className={confidence >= 60 ? 'text-emerald-600' : 'text-red-600'}>
                      {confidence}% ({confidence >= 60 ? 'Clear' : 'Low / Noisy'})
                    </span>
                  </div>
                )}
              </div>
            )}

            {transcript && (
              <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-4 text-left shadow-sm">
                <p className="text-[11px] font-bold uppercase text-slate-400">Live Transcript</p>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">"{transcript}"</p>
              </div>
            )}
          </>
        )}

        {/* PROCESSING */}
        {step === 'PROCESSING' && (
          <div className="py-8 space-y-3">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto animate-spin">
              <RefreshCw className="w-8 h-8" />
            </div>
            <p className="text-xl font-black text-slate-900">{statusMessage}</p>
          </div>
        )}

        {/* STEP 5: Ask for ONE missing detail (location) */}
        {step === 'NEED_INFO' && understanding && (
          <div className="w-full max-w-xl space-y-4">
            <div className="bg-white border-2 border-amber-300 rounded-2xl p-5 text-left space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                  One Quick Detail Needed
                </span>
                <button
                  type="button"
                  onClick={() => speakText(understanding.reply_text)}
                  className="text-emerald-700 text-xs font-bold flex items-center gap-1"
                >
                  <Volume2 className="w-4 h-4" /> Replay
                </button>
              </div>
              <p className="text-2xl font-black text-slate-900">{understanding.reply_text}</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={handleUseGPS}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-lg font-black px-5 py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2"
              >
                <MapPin className="w-6 h-6" />
                <span>Use My GPS</span>
              </button>
              <button
                type="button"
                onClick={() => startListening()}
                className="flex-1 bg-slate-900 hover:bg-slate-800 text-white text-lg font-black px-5 py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2"
              >
                <Mic className="w-6 h-6" />
                <span>Speak Location</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 6 & 7: Match + Confirm by Voice */}
        {step === 'CONFIRM' && understanding && (
          <div className="w-full max-w-2xl space-y-4 text-left">
            {/* Red-flag / Urgency Banner */}
            <div
              className={`rounded-2xl p-4 text-white flex items-center justify-between ${
                understanding.urgency === 'EMERGENCY' ? 'bg-[#C8372D]' : 'bg-emerald-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-7 h-7 flex-shrink-0" />
                <div>
                  <p className="text-xs font-bold uppercase opacity-90">
                    {understanding.urgency} • {understanding.intent}
                  </p>
                  <p className="text-lg sm:text-xl font-black">
                    {understanding.patient} • {understanding.location}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakText(understanding.reply_text)}
                className="bg-white/20 hover:bg-white/30 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1"
              >
                <Volume2 className="w-4 h-4" /> Speak
              </button>
            </div>

            {/* Spoken Reply Readback */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <p className="text-lg sm:text-xl font-bold text-slate-900">{understanding.reply_text}</p>
            </div>

            {/* Matched Hospital & Ambulance */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {understanding.matchedHospital && (
                <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-1.5 shadow-sm">
                  <p className="text-[11px] font-extrabold uppercase text-emerald-700">
                    Nearest Matched Hospital
                  </p>
                  <p className="text-base font-black text-slate-900">
                    {understanding.matchedHospital.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
                      {understanding.matchedHospital.icuBedsFree} Free ICU Beds
                    </span>
                    <span className="text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Updated {formatTimeAgo(understanding.matchedHospital.lastUpdated)}
                    </span>
                  </div>
                </div>
              )}

              {understanding.matchedAmbulance && (
                <div className="bg-white border border-red-200 rounded-2xl p-4 space-y-1.5 shadow-sm">
                  <p className="text-[11px] font-extrabold uppercase text-red-700">
                    Nearest Ambulance Ready
                  </p>
                  <p className="text-base font-black text-slate-900">
                    {understanding.matchedAmbulance.vehicleNumber}
                  </p>
                  <p className="text-xs font-bold text-slate-600">
                    {understanding.matchedAmbulance.type} • ETA{' '}
                    <span className="text-red-600 text-sm font-black">
                      {understanding.matchedAmbulance.etaMinutes} mins
                    </span>
                  </p>
                </div>
              )}
            </div>

            {/* Confirm Prompt + Big YES / Voice Confirm */}
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-4 space-y-3 text-center">
              <p className="text-lg font-black text-slate-900">{selectedLang.confirmQuestion}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={handleConfirmDispatch}
                  className="sm:col-span-2 bg-[#059669] hover:bg-emerald-700 text-white text-xl font-black py-4 px-6 rounded-2xl shadow-lg flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-7 h-7" />
                  <span>{selectedLang.yesLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startListening({ isConfirmTurn: true })}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-base font-bold py-4 px-4 rounded-2xl flex items-center justify-center gap-2"
                >
                  <Mic className="w-5 h-5" />
                  <span>Say Yes / No</span>
                </button>
              </div>
              <button
                type="button"
                onClick={resetFlow}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 underline"
              >
                {selectedLang.noLabel}
              </button>
            </div>
          </div>
        )}

        {/* STEP 8 & 9: Dispatched Success Card + Mock WhatsApp Summary + 112 */}
        {step === 'DISPATCHED' && dispatchResult && (
          <div className="w-full max-w-2xl bg-white border-2 border-emerald-500 rounded-3xl p-6 text-left space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="w-8 h-8" />
                <div>
                  <p className="text-xs font-extrabold uppercase">Dispatched • {dispatchResult.id}</p>
                  <h3 className="text-2xl font-black text-slate-900">Help Is On The Way</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={resetFlow}
                className="text-xs font-bold bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-xl"
              >
                New Request
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500">Ambulance</p>
                <p className="text-lg font-black text-slate-900">{dispatchResult.ambulanceNumber}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500">Estimated Arrival</p>
                <p className="text-lg font-black text-[#C8372D]">{dispatchResult.etaMinutes} mins</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500">Hospital</p>
                <p className="text-sm font-black text-slate-900">{dispatchResult.hospitalName}</p>
              </div>
            </div>

            {/* Mock WhatsApp / SMS summary */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-emerald-800">
                  WhatsApp / SMS Family Summary (Mock)
                </span>
                <button
                  type="button"
                  onClick={copyWhatsapp}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                >
                  {copiedWhatsapp ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedWhatsapp ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-sm font-medium text-slate-800">{dispatchResult.whatsappSummary}</p>
            </div>

            {/* Always end with 112 */}
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-base font-black text-[#C8372D]">{selectedLang.call112}</p>
              <a
                href="tel:112"
                className="inline-flex items-center justify-center gap-2 bg-[#C8372D] text-white font-black px-4 py-2.5 rounded-xl text-sm"
              >
                <PhoneCall className="w-4 h-4" /> Call 112
              </a>
            </div>
          </div>
        )}

        {/* Fallback Typed Input (when noisy retries >= 2 or SpeechRecognition unavailable) */}
        {step === 'FALLBACK_TEXT' && (
          <div className="w-full max-w-xl space-y-3">
            <p className="text-base font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              {statusMessage}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typedInput.trim()) processTranscript(typedInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder="Type what happened & your area (e.g. Chest pain, Saket)..."
                className="flex-1 rounded-2xl border-2 border-slate-300 px-4 py-3 text-base font-medium focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-5 py-3 rounded-2xl flex items-center gap-2"
              >
                <Send className="w-5 h-5" />
                <span>Send</span>
              </button>
            </form>
            <button
              type="button"
              onClick={resetFlow}
              className="text-xs font-bold text-emerald-700 underline"
            >
              Try voice again
            </button>
          </div>
        )}

        {/* 4 Large Icon Fallback Buttons (Always accessible) */}
        <div className="w-full pt-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Or tap a quick service button
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={onOpenAmbulanceModal}
              className="bg-white hover:border-red-500 border-2 border-slate-200 rounded-2xl p-4 flex flex-col items-center gap-2 shadow-sm transition-all"
            >
              <Ambulance className="w-8 h-8 text-[#C8372D]" />
              <span className="text-base font-black text-slate-900">Ambulance</span>
            </button>
            <Link
              to="/coordination"
              className="bg-white hover:border-emerald-500 border-2 border-slate-200 rounded-2xl p-4 flex flex-col items-center gap-2 shadow-sm transition-all"
            >
              <Layers className="w-8 h-8 text-blue-600" />
              <span className="text-base font-black text-slate-900">ICU Bed</span>
            </Link>
            <Link
              to="/bloodbank"
              className="bg-white hover:border-rose-500 border-2 border-slate-200 rounded-2xl p-4 flex flex-col items-center gap-2 shadow-sm transition-all"
            >
              <Droplet className="w-8 h-8 text-rose-600" />
              <span className="text-base font-black text-slate-900">Blood</span>
            </Link>
            <Link
              to="/reception"
              className="bg-white hover:border-emerald-500 border-2 border-slate-200 rounded-2xl p-4 flex flex-col items-center gap-2 shadow-sm transition-all"
            >
              <Stethoscope className="w-8 h-8 text-[#059669]" />
              <span className="text-base font-black text-slate-900">Doctor</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 3 One-Tap Demo Scenarios */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-400">
          <Sparkles className="w-4 h-4" />
          <span>Demo Mode — 1-Tap Scripted Scenarios</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {DEMO_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => runDemoScenario(sc)}
              className="bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl p-3 text-left transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-white">{sc.label}</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  {sc.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-1 line-clamp-1">"{sc.transcript}"</p>
            </button>
          ))}
        </div>
      </div>

      {/* One-line Privacy & Consent Notice */}
      <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
        <span>{selectedLang.consent}</span>
      </div>
    </section>
  );
};
