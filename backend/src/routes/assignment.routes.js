'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/assignment.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { uploadQuestionFiles } = require('../middleware/upload');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate);

const bool = z.preprocess(
  (value) => (value === undefined || value === null || value === '' ? undefined : value === true || value === 'true' || value === '1'),
  z.boolean()
);
const date = z.preprocess((value) => (value === '' || value === null ? undefined : value), z.coerce.date());
const idParams = z.object({ id: z.coerce.number().int().positive() });

const assignmentBody = z.object({
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().min(3).max(20000),
  classroomId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  maxMarks: z.coerce.number().int().min(1).max(1000),
  dueDate: z.coerce.date(),
  publishDate: date.optional(),
  allowLate: bool.optional(),
  allowResubmission: bool.optional(),
  status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
});

router.get(
  '/',
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().positive().max(100).optional(),
      status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']).optional(),
      submissionStatus: z.enum(['PENDING', 'SUBMITTED', 'LATE', 'EVALUATED', 'REVIEWED', 'RESUBMISSION_REQUESTED']).optional(),
      subjectId: z.coerce.number().int().positive().optional(),
      classroomId: z.coerce.number().int().positive().optional(),
      search: z.string().trim().max(120).optional(),
    }),
  }),
  c.list
);

router.get('/:id', validate({ params: idParams }), c.detail);

router.post('/', authorize(ROLES.TEACHER), uploadQuestionFiles, validate({ body: assignmentBody }), c.create);
router.patch(
  '/:id',
  authorize(ROLES.TEACHER),
  uploadQuestionFiles,
  validate({ params: idParams, body: assignmentBody.partial() }),
  c.update
);
router.post('/:id/publish', authorize(ROLES.TEACHER), validate({ params: idParams }), c.publish);
router.post('/:id/close', authorize(ROLES.TEACHER), validate({ params: idParams }), c.close);
router.delete('/:id', authorize(ROLES.TEACHER), validate({ params: idParams }), c.remove);
router.delete(
  '/:id/attachments/:attachmentId',
  authorize(ROLES.TEACHER),
  validate({ params: z.object({ id: z.coerce.number().int().positive(), attachmentId: z.coerce.number().int().positive() }) }),
  c.removeAttachment
);

module.exports = router;
