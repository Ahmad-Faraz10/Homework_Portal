'use strict';
const express = require('express');
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/auth.controller');

const router = express.Router();

router.post('/register', controller.register);
router.post('/login', controller.login);
router.get('/me', authenticate, controller.me);
router.patch('/password', authenticate, controller.changePassword);

module.exports = router;
