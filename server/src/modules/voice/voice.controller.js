import * as voiceService from './voice.service.js';
import { sendSuccess, sendError } from '../../utils/response.js';

export const understand = async (req, res) => {
  try {
    const { transcript, language, history, locationHint, latitude, longitude } = req.body || {};
    if (!transcript || !String(transcript).trim()) {
      return sendError(res, 'Transcript is required', 400);
    }
    const result = await voiceService.understandVoiceTranscript({
      transcript: String(transcript),
      language,
      history: Array.isArray(history) ? history : [],
      locationHint: locationHint || '',
      latitude: latitude ?? null,
      longitude: longitude ?? null,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return sendError(res, error.message || 'Voice understanding failed', 500);
  }
};

export const resources = (req, res) => {
  return sendSuccess(res, voiceService.getResources());
};

export const dispatch = (req, res) => {
  try {
    const record = voiceService.createDispatch(req.body || {});
    return sendSuccess(res, record, 201);
  } catch (error) {
    return sendError(res, error.message || 'Dispatch failed', 500);
  }
};

export const listDispatches = (req, res) => {
  return sendSuccess(res, voiceService.listDispatches());
};

export const updateDispatch = (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const updated = voiceService.updateDispatchStatus(id, status);
  if (!updated) return sendError(res, 'Dispatch alert not found', 404);
  return sendSuccess(res, updated);
};

export const updateHospitalBeds = (req, res) => {
  const { hospitalId } = req.params;
  const { icuBedsFree } = req.body || {};
  const updated = voiceService.updateHospitalIcuBeds(hospitalId, icuBedsFree);
  if (!updated) return sendError(res, 'Hospital not found', 404);
  return sendSuccess(res, updated);
};
