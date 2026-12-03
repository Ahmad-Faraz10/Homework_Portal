'use strict';
const { Router } = require('express');
const c = require('../controllers/subject.controller');
const { authenticate } = require('../middleware/auth');

const router = Router();
router.use(authenticate);
router.get('/', c.list);

module.exports = router;
