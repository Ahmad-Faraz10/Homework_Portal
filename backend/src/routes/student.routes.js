'use strict';
const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadSubmissionFiles } = require('../middleware/upload');
const { ROLES } = require('../config/constants');
const controller = require('../controllers/student.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.STUDENT));

router.get('/overview', controller.overview);
router.get('/profile', controller.getProfile);
router.patch('/profile', controller.updateProfile);
router.get('/homework', controller.listHomework);
router.get('/homework/:id', controller.getHomework);
router.post('/homework/:id/submit', uploadSubmissionFiles, controller.submitHomework);
router.get('/results', controller.listResults);

module.exports = router;
