'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/file.controller');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = Router();
router.use(authenticate);

const params = z.object({ id: z.coerce.number().int().positive() });
router.get('/assignment/:id', validate({ params }), c.assignmentAttachment);
router.get('/submission/:id', validate({ params }), c.submissionFile);

module.exports = router;
