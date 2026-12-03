'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { getPagination, paginated } = require('../utils/pagination');

const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const unreadOnly = req.query.unread === 'true';
  const where = { userId: req.user.id, ...(unreadOnly ? { isRead: false } : {}) };

  const [items, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: req.user.id, isRead: false } }),
  ]);

  res.json({ success: true, data: { ...paginated(items, total, { page, limit }), unread } });
});

const unreadCount = asyncHandler(async (req, res) => {
  const unread = await prisma.notification.count({ where: { userId: req.user.id, isRead: false } });
  res.json({ success: true, data: { unread } });
});

const markRead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const notification = await prisma.notification.findUnique({ where: { id } });
  if (!notification || notification.userId !== req.user.id) throw ApiError.notFound('Notification not found');
  const updated = await prisma.notification.update({ where: { id }, data: { isRead: true } });
  res.json({ success: true, data: { notification: updated } });
});

const markAllRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user.id, isRead: false }, data: { isRead: true } });
  res.json({ success: true, message: 'All notifications marked as read' });
});

module.exports = { list, unreadCount, markRead, markAllRead };
