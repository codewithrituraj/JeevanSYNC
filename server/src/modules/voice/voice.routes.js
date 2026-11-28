import { Router } from 'express';
import * as voiceController from './voice.controller.js';

const router = Router();

router.post('/understand', voiceController.understand);
router.get('/resources', voiceController.resources);
router.post('/dispatch', voiceController.dispatch);
router.get('/dispatches', voiceController.listDispatches);
router.patch('/dispatches/:id', voiceController.updateDispatch);
router.patch('/hospitals/:hospitalId/beds', voiceController.updateHospitalBeds);

export default router;
