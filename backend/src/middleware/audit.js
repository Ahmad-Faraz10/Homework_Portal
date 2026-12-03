'use strict';
const prisma = require('../config/db');

// Best-effort audit trail; never blocks the request path on failure.
const recordAudit = (req, { action, entity, entityId, meta }) => {
  const entry = {
    userId: req.user?.id || null,
    action,
    entity,
    entityId: entityId != null ? String(entityId) : null,
    meta: meta ? JSON.stringify(meta).slice(0, 4000) : null,
    ip: req.ip || null,
    userAgent: (req.headers['user-agent'] || '').slice(0, 255) || null,
  };
  prisma.auditLog.create({ data: entry }).catch((error) => {
    console.error('[audit] failed to record entry', action, error.message);
  });
};

module.exports = { recordAudit };
