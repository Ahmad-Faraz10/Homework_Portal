'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/result.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate);

router.get('/me', authorize(ROLES.STUDENT), c.me);
router.get('/student/:studentId', authorize(ROLES.ADMIN, ROLES.TEACHER), validate({ params: z.object({ studentId: z.coerce.number().int().positive() }) }), c.forStudent);
router.get('/assignment/:assignmentId', authorize(ROLES.ADMIN, ROLES.TEACHER), validate({ params: z.object({ assignmentId: z.coerce.number().int().positive() }) }), c.forAssignment);

module.exports = router;
