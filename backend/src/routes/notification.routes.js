'use strict';
const { Router } = require('express');
const { z } = require('zod');
const c = require('../controllers/notification.controller');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = Router();
router.use(authenticate);

router.get('/', validate({ query: z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().positive().max(100).optional(), unread: z.enum(['true', 'false']).optional() }) }), c.list);
router.get('/unread-count', c.unreadCount);
router.patch('/read-all', c.markAllRead);
router.patch('/:id/read', validate({ params: z.object({ id: z.coerce.number().int().positive() }) }), c.markRead);

module.exports = router;
