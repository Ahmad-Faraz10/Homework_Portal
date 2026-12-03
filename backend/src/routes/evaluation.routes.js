'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/evaluation.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN));

const params = z.object({ submissionId: z.coerce.number().int().positive() });

router.get('/:submissionId', validate({ params }), c.get);
router.put(
  '/:submissionId',
  validate({
    params,
    body: z.object({
      marks: z.number().int().min(0).max(1000).optional().nullable(),
      comments: z.string().trim().max(4000).optional(),
      publish: z.boolean().optional(),
      requestCorrection: z.boolean().optional(),
    }),
  }),
  c.save
);

module.exports = router;
