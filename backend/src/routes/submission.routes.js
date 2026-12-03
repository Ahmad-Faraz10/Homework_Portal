'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/submission.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { uploadSubmissionFiles } = require('../middleware/upload');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate);

const boolQuery = z.preprocess(
  (value) => (value === undefined || value === '' ? undefined : value === 'true' || value === '1'),
  z.boolean()
);

router.get('/my', authorize(ROLES.STUDENT), c.mySubmissions);
router.get('/pending', authorize(ROLES.TEACHER), c.pending);

router.get(
  '/',
  authorize(ROLES.TEACHER, ROLES.ADMIN),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().positive().max(100).optional(),
      assignmentId: z.coerce.number().int().positive().optional(),
      classroomId: z.coerce.number().int().positive().optional(),
      subjectId: z.coerce.number().int().positive().optional(),
      status: z.enum(['PENDING', 'SUBMITTED', 'LATE', 'UNDER_REVIEW', 'EVALUATED', 'RESUBMISSION_REQUESTED']).optional(),
      late: boolQuery.optional(),
      search: z.string().trim().max(120).optional(),
    }),
  }),
  c.list
);

router.post(
  '/',
  authorize(ROLES.STUDENT),
  uploadSubmissionFiles,
  validate({
    body: z.object({
      assignmentId: z.coerce.number().int().positive(),
      answerText: z.string().max(50000).optional(),
    }),
  }),
  c.submit
);

router.get('/:id', validate({ params: z.object({ id: z.coerce.number().int().positive() }) }), c.detail);

module.exports = router;
