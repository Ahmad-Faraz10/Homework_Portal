'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/class.controller');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = Router();
const params = z.object({ id: z.coerce.number().int().positive() });

// Registration options are public so prospective students can pick class/session.
router.get('/options', c.options);

router.use(authenticate);
router.get('/', c.list);
router.get('/:id', validate({ params }), c.detail);
router.get('/:id/students', validate({ params }), c.students);

module.exports = router;
