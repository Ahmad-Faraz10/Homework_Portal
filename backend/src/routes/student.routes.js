'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/student.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, password } = require('../middleware/validate');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate, authorize(ROLES.STUDENT));

const sessionQuery = z.object({
  academicSessionId: z.coerce.number().int().positive().optional(),
});

router.get('/dashboard', c.dashboard);
router.get('/profile', c.profile);
router.patch(
  '/profile',
  validate({
    body: z.object({
      fullName: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().max(20).optional(),
      parentName: z.string().trim().max(120).optional(),
      parentContact: z.string().trim().max(20).optional(),
    }),
  }),
  c.updateProfile
);
router.post(
  '/change-password',
  validate({
    body: z.object({
      currentPassword: z.string().min(1),
      newPassword: password,
    }),
  }),
  c.changePassword
);
router.get('/classrooms', c.classrooms);
router.get('/sessions', c.sessions);
router.get('/results', validate({ query: sessionQuery }), c.results);
router.get('/performance', validate({ query: sessionQuery }), c.performance);

module.exports = router;
