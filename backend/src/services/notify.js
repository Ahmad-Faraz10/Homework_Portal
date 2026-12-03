'use strict';
const prisma = require('../config/db');

/** In-app notifications. Failures never break the primary request. */
async function notify({ userId, title, message, type, link }) {
  try {
    if (!userId) return null;
    return await prisma.notification.create({
      data: { userId, title, message, type, link: link || null },
    });
  } catch (error) {
    console.error('[notify] failed', error.message);
    return null;
  }
}

async function notifyMany(userIds, payload) {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  await Promise.all(unique.map((userId) => notify({ ...payload, userId })));
}

async function notifyTeacherOfClassroom(classromId, payload, excludeUserId) {
  const classrom = await prisma.classroom.findUnique({
    where: { id: classromId },
    include: { teacher: true, classSubjects: true },
  });
  if (!classrom) return;
  const userIds = new Set();
  if (classrom.teacher?.userId) userIds.add(classrom.teacher.userId);
  for (const link of classrom.classSubjects || []) {
    const teacher = await prisma.teacherProfile.findUnique({ where: { id: link.teacherId } });
    if (teacher?.userId) userIds.add(teacher.userId);
  }
  if (excludeUserId) userIds.delete(excludeUserId);
  await notifyMany([...userIds], payload);
}

module.exports = { notify, notifyMany, notifyTeacherOfClassroom };
