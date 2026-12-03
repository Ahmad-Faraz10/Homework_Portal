'use strict';
const express = require('express');
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/file.controller');

const router = express.Router();

router.use(authenticate);
router.get('/assignment/:id', controller.sendAssignmentFile);
router.get('/submission/:id', controller.sendSubmissionFile);

module.exports = router;
