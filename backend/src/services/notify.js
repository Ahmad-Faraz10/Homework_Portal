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

async function notifyTeacherOfClassroom(classroomId, payload, excludeUserId) {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: { teacher: true, classSubjects: true },
  });
  if (!classroom) return;
  const userIds = new Set();
  if (classroom.teacher?.userId) userIds.add(classroom.teacher.userId);
  for (const link of classroom.classSubjects || []) {
    const teacher = await prisma.teacherProfile.findUnique({ where: { id: link.teacherId } });
    if (teacher?.userId) userIds.add(teacher.userId);
  }
  if (excludeUserId) userIds.delete(excludeUserId);
  await notifyMany([...userIds], payload);
}

module.exports = { notify, notifyMany, notifyTeacherOfClassroom };
