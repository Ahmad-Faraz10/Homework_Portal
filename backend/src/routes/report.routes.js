'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate);

router.get('/overview', authorize(ROLES.ADMIN), c.overview);
router.get('/teachers', authorize(ROLES.ADMIN), c.teachers);
router.get('/subjects', authorize(ROLES.ADMIN, ROLES.TEACHER), c.subjects);
router.get('/class/:classroomId', authorize(ROLES.ADMIN, ROLES.TEACHER), validate({ params: z.object({ classroomId: z.coerce.number().int().positive() }) }), c.classroom);
router.get('/student/:studentId', authorize(ROLES.ADMIN, ROLES.TEACHER), validate({ params: z.object({ studentId: z.coerce.number().int().positive() }) }), c.student);

module.exports = router;
