'use strict';
const { Router } = require('express');
const c = require('../controllers/teacher.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, z, optionalText } = require('../middleware/validate');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate, authorize(ROLES.TEACHER));

const idParams = z.object({ id: z.coerce.number().int().positive() });

router.get('/dashboard', c.dashboard);
router.get('/profile', c.getProfile);
router.patch(
  '/profile',
  validate({
    body: z.object({
      fullName: z.string().trim().min(3).max(120).optional(),
      phone: optionalText(20),
      qualification: optionalText(120),
      department: optionalText(120),
      bio: optionalText(2000),
    }),
  }),
  c.updateProfile
);

router.get('/classrooms', c.listClassrooms);
router.get('/classrooms/:id', validate({ params: idParams }), c.classroomDetail);
router.post(
  '/classrooms/requests',
  validate({
    body: z.object({
      requestedName: z.string().trim().min(1).max(40),
      requestedSection: z.string().trim().min(1).max(10),
      subjectId: z.coerce.number().int().positive().optional(),
      reason: optionalText(500),
    }),
  }),
  c.requestClassroom
);

router.get(
  '/enrollments',
  validate({
    query: z.object({
      status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
      classroomId: z.coerce.number().int().positive().optional(),
    }),
  }),
  c.listEnrollments
);
router.patch(
  '/enrollments/:id',
  validate({
    params: idParams,
    body: z.object({ decision: z.enum(['APPROVE', 'REJECT']), note: optionalText(255) }),
  }),
  c.decideEnrollment
);

router.get('/students/:id/performance', validate({ params: idParams }), c.studentPerformance);
router.get('/reports', c.reports);

module.exports = router;
