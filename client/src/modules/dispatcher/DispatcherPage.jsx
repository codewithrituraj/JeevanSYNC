import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Ambulance,
  RefreshCw,
  Clock,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Building,
  ArrowLeft,
  Plus,
  Minus,
  Radio,
} from 'lucide-react';
import api from '../../services/api';

const formatTimeAgo = (iso) => {
  if (!iso) return 'just now';
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return `${mins}m ago`;
};

const STATUS_BADGE = {
  DISPATCHED: 'bg-red-100 text-red-800 border-red-200',
  EN_ROUTE: 'bg-amber-100 text-amber-800 border-amber-200',
  ARRIVED: 'bg-blue-100 text-blue-800 border-blue-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export const DispatcherPage = () => {
  const [dispatches, setDispatches] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    try {
      const [dispRes, resRes] = await Promise.allSettled([
        api.get('/voice/dispatches'),
        api.get('/voice/resources'),
      ]);
      if (dispRes.status === 'fulfilled' && dispRes.value.success) {
        setDispatches(dispRes.value.data || []);
      }
      if (resRes.status === 'fulfilled' && resRes.value.success) {
        setHospitals(resRes.value.data?.hospitals || []);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 3000);
    return () => clearInterval(timer);
  }, []);

  const handleStatusChange = async (id, status) => {
    const res = await api.patch(`/voice/dispatches/${id}`, { status });
    if (res.success) loadData();
  };

  const handleUpdateBeds = async (hospitalId, nextCount) => {
    const res = await api.patch(`/voice/hospitals/${hospitalId}/beds`, {
      icuBedsFree: Math.max(0, nextCount),
    });
    if (res.success) loadData();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-red-100 text-[#C8372D] flex items-center justify-center flex-shrink-0">
            <Ambulance className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                Hospital & Ambulance Dispatcher
              </h1>
              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                <Radio className="w-3 h-3 animate-pulse" /> Live Feed
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Structured emergency alerts from voice triage & live ICU bed inventory
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3.5 py-2.5 rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Voice Home</span>
          </Link>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Live Structured Alerts */}
      <div className="space-y-3">
        <h2 className="text-lg font-black text-slate-900">
          Incoming Structured Alerts ({dispatches.length})
        </h2>

        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Loading live dispatch feed...
          </div>
        ) : dispatches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No active alerts yet. Trigger a voice emergency on the home screen to see it appear here instantly.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {dispatches.map((alert) => (
              <div
                key={alert.id}
                className="bg-white rounded-2xl border-2 border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black px-2.5 py-1 rounded-full bg-red-600 text-white">
                      {alert.urgency}
                    </span>
                    <span
                      className={`text-xs font-extrabold px-2.5 py-1 rounded-full border ${
                        STATUS_BADGE[alert.status] || 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {alert.status}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {alert.id} • Lang: {String(alert.language || 'hi').toUpperCase()} • {formatTimeAgo(alert.createdAt)}
                    </span>
                  </div>

                  <p className="text-lg font-black text-slate-900">
                    {alert.patient} — <span className="text-[#C8372D]">{alert.symptoms}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-600">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-4 h-4 text-emerald-600" />
                      {alert.location}
                    </span>
                    <span className="flex items-center gap-1">
                      <Ambulance className="w-4 h-4 text-red-600" />
                      {alert.ambulanceNumber} (ETA {alert.etaMinutes}m)
                    </span>
                    <span className="flex items-center gap-1">
                      <Building className="w-4 h-4 text-blue-600" />
                      {alert.hospitalName} ({alert.icuBedsRemaining} ICU free)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  {['DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'COMPLETED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(alert.id, st)}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                        alert.status === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hospital Reception Live ICU Bed Updater */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-slate-900">
            Network Hospitals — Live ICU Bed & Blood Stock (8 Seeded)
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Receptionists can update bed counts in 1 tap
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hospitals.map((h) => (
            <div
              key={h.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-black text-slate-900">{h.name}</p>
                <p className="text-xs text-slate-500">
                  {h.area}, {h.city} • Updated {formatTimeAgo(h.lastUpdated)}
                </p>
                <p className="text-[11px] font-bold text-rose-700">
                  Blood O-: {h.bloodUnits?.['O-'] ?? 0}u | O+: {h.bloodUnits?.['O+'] ?? 0}u | A+: {h.bloodUnits?.['A+'] ?? 0}u
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleUpdateBeds(h.id, h.icuBedsFree - 1)}
                  className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                  aria-label="Decrease ICU beds"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="text-center min-w-[64px]">
                  <p className="text-lg font-black text-emerald-700">{h.icuBedsFree}</p>
                  <p className="text-[10px] font-bold uppercase text-slate-400">ICU Free</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUpdateBeds(h.id, h.icuBedsFree + 1)}
                  className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                  aria-label="Increase ICU beds"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
