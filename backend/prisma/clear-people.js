'use strict';
/**
 * Removes every teacher and student (plus the school data that depends on them)
 * while keeping the admin account, academic sessions and subjects.
 *
 * Usage: npm run db:clear-people
 */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  // Child-first deletion keeps foreign keys valid on both MySQL and SQLite.
  const removed = {};
  removed.notifications = (await prisma.notification.deleteMany()).count;
  removed.evaluations = (await prisma.evaluation.deleteMany()).count;
  removed.submissionFiles = (await prisma.submissionFile.deleteMany()).count;
  removed.submissionAttempts = (await prisma.submissionAttempt.deleteMany()).count;
  removed.submissions = (await prisma.submission.deleteMany()).count;
  removed.assignmentAttachments = (await prisma.assignmentAttachment.deleteMany()).count;
  removed.assignments = (await prisma.assignment.deleteMany()).count;
  removed.enrollments = (await prisma.studentEnrollment.deleteMany()).count;
  removed.classroomRequests = (await prisma.classroomRequest.deleteMany()).count;
  removed.teacherClassSubjects = (await prisma.teacherClassSubject.deleteMany()).count;
  removed.classrooms = (await prisma.classroom.deleteMany()).count;
  removed.studentProfiles = (await prisma.studentProfile.deleteMany()).count;
  removed.teacherProfiles = (await prisma.teacherProfile.deleteMany()).count;
  removed.auditLogs = (await prisma.auditLog.deleteMany()).count;
  removed.users = (await prisma.user.deleteMany({ where: { role: { not: 'ADMIN' } } })).count;

  const remaining = {
    admins: await prisma.user.count({ where: { role: 'ADMIN' } }),
    teachers: await prisma.user.count({ where: { role: 'TEACHER' } }),
    students: await prisma.user.count({ where: { role: 'STUDENT' } }),
    subjects: await prisma.subject.count(),
    sessions: await prisma.academicSession.count(),
  };

  console.log('Removed teachers and students with their dependent records:');
  for (const [key, value] of Object.entries(removed)) console.log(`  ${key.padEnd(22)} ${value}`);
  console.log('Remaining:');
  for (const [key, value] of Object.entries(remaining)) console.log(`  ${key.padEnd(22)} ${value}`);
}

main()
  .catch((error) => {
    console.error('[clear-people] failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
