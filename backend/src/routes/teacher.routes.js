'use strict';
const express = require('express');
const { authenticate, authorize, requireTeacherProfile } = require('../middleware/auth');
const { uploadQuestionFiles } = require('../middleware/upload');
const { ROLES } = require('../config/constants');
const controller = require('../controllers/teacher.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.TEACHER), requireTeacherProfile);

router.get('/profile', controller.getProfile);
router.get('/homework', controller.listHomework);
router.post('/homework', uploadQuestionFiles, controller.createHomework);
router.get('/homework/:id', controller.getHomework);
router.patch('/homework/:id', controller.updateHomework);
router.delete('/homework/:id', controller.deleteHomework);
router.post('/submissions/:id/grade', controller.gradeSubmission);

module.exports = router;
